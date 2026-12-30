package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.repository.MaintenancePlanRepository;
import com.smartfleet.smartfleet.repository.IncidentRepository;
import com.smartfleet.smartfleet.dto.FleetAlertResponse;
import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.repository.DriverRepository;
import com.smartfleet.smartfleet.repository.GpsTrackerRepository;
import com.smartfleet.smartfleet.repository.MissionRepository;
import com.smartfleet.smartfleet.repository.VehicleDocumentRepository;
import com.smartfleet.smartfleet.repository.VehicleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

/**
 * Alertes de flotte, dérivées de l'état réel du parc.
 *
 * Aucune alerte n'est stockée. Une alerte décrit une situation, pas un
 * événement : un véhicule dont le carburant remonte cesse d'alerter de lui-même,
 * sans qu'un opérateur ait à clore une ligne. Une table d'alertes obligerait à
 * maintenir une copie de l'état, qui se désynchronise dès la première mise à
 * jour manquée — et une alerte fantôme fait perdre confiance dans toutes les
 * autres.
 *
 * Chaque règle est isolée dans sa méthode, ce qui permet d'en ajouter ou d'en
 * ajuster une sans toucher aux autres.
 *
 * L'expiration des permis est couverte depuis que l'entité Driver porte
 * l'échéance : un conducteur sans date renseignée n'alerte pas, l'absence de
 * donnée n'étant pas une anomalie mais un défaut de saisie signalé ailleurs.
 */
@Service
@RequiredArgsConstructor
public class AlertService {

    /**
     * Sous ce niveau, l'engin ne peut plus partir en mission sans ravitaillement.
     */
    static final int FUEL_CRITICAL = 15;

    /** Niveau à partir duquel il faut planifier un plein. */
    static final int FUEL_LOW = 30;

    /**
     * Au-delà de ce retard, une mission non clôturée relève de l'oubli de saisie
     * ou d'un incident : quelques heures de dépassement restent courantes sur le
     * terrain et ne justifient pas d'alerter.
     */
    static final Duration MISSION_OVERDUE_GRACE = Duration.ofHours(12);

    /** Fenêtre de préavis : le temps qu'il faut pour organiser un renouvellement. */
    static final int LICENSE_WARNING_DAYS = 30;

    /**
     * Préavis avant la fin d'une location d'engin externe : le temps de
     * négocier une prolongation ou de planifier la restitution sans qu'une
     * mission ne reste en plan.
     */
    static final int CONTRACT_WARNING_DAYS = 15;

    /** Une mission qui part dans ce délai est touchée par l'indisponibilité de son engin. */
    static final int NEXT_BOOKING_DAYS = 2;

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final VehicleRepository vehicleRepository;
    private final MissionRepository missionRepository;
    private final DriverRepository driverRepository;
    private final VehicleDocumentRepository documentRepository;
    private final IncidentRepository incidentRepository;
    private final MaintenancePlanRepository planRepository;
    private final GpsTrackerRepository gpsTrackerRepository;

    /**
     * Alertes courantes de la flotte, les plus graves en tête.
     *
     * En lecture seule : la méthode observe l'état, elle ne le modifie pas.
     */
    @Transactional(readOnly = true)
    public List<FleetAlertResponse> currentAlerts() {
        List<FleetAlertResponse> alerts = new ArrayList<>();
        LocalDateTime now = LocalDateTime.now();

        for (Vehicle vehicle : vehicleRepository.findByArchivedAtIsNull()) {
            addFuelAlert(alerts, vehicle, now);
            addAvailabilityAlert(alerts, vehicle, now);
            addConditionAlert(alerts, vehicle, now);
            addRentalContractAlert(alerts, vehicle, now);
        }

        addDocumentAlerts(alerts, now);
        addIncidentAlerts(alerts, now);
        addPlanAlerts(alerts, now);
        addZoneAlerts(alerts);

        List<Mission> missions = missionRepository.findAll();
        for (Mission mission : missions) {
            addOverdueMissionAlert(alerts, mission, missions, now);
            addBlockedMissionAlert(alerts, mission, now);
        }

        for (Driver driver : driverRepository.findAll()) {
            addDriverAvailabilityAlert(alerts, driver, now);
            addLicenseAlert(alerts, driver, now);
        }

        // Les urgences d'abord : c'est l'ordre dans lequel l'écran les présente,
        // et il ne doit pas dépendre de l'ordre de parcours des tables.
        alerts.sort(Comparator.comparingInt(a -> severityRank(a.getSeverity())));
        return alerts;
    }

    /** Alertes concernant un conducteur donné, pour son espace personnel. */
    @Transactional(readOnly = true)
    public List<FleetAlertResponse> alertsForDriver(String driverId) {
        List<FleetAlertResponse> alerts = new ArrayList<>();
        LocalDateTime now = LocalDateTime.now();

        List<Mission> missions = missionRepository.findAll();
        for (Mission mission : missions) {
            if (mission.getDriver() != null && driverId.equals(mission.getDriver().getId())) {
                addOverdueMissionAlert(alerts, mission, missions, now);
            }
        }

        // Le véhicule affecté concerne directement son conducteur : un plein à
        // prévoir est son affaire avant d'être celle du gestionnaire.
        for (Vehicle vehicle : vehicleRepository.findByArchivedAtIsNull()) {
            Driver assigned = vehicle.getAssignedDriver();
            if (assigned != null && driverId.equals(assigned.getId())) {
                addFuelAlert(alerts, vehicle, now);
                addConditionAlert(alerts, vehicle, now);
            }
        }

        alerts.sort(Comparator.comparingInt(a -> severityRank(a.getSeverity())));
        return alerts;
    }

    // ------------------------------------------------------------------
    // Règles
    // ------------------------------------------------------------------

    private void addFuelAlert(List<FleetAlertResponse> alerts, Vehicle v, LocalDateTime now) {
        Integer fuel = v.getFuelLevel();
        if (fuel == null || fuel > FUEL_LOW) {
            return;
        }

        boolean critical = fuel <= FUEL_CRITICAL;
        alerts.add(FleetAlertResponse.builder()
            .id("fuel-low:" + v.getId())
            .severity(critical ? FleetAlertResponse.URGENT : FleetAlertResponse.ATTENTION)
            .title(critical ? "Carburant critique" : "Carburant faible")
            .detail(label(v) + " : niveau à " + fuel + " %"
                + (critical ? ", ravitaillement requis avant toute mission." : ", plein à planifier."))
            .time(iso(now))
            .read(false)
            .resourceType("VEHICLE")
            .resourceId(v.getId())
            .rule("FUEL_LOW")
            .build());
    }

    private void addAvailabilityAlert(List<FleetAlertResponse> alerts, Vehicle v, LocalDateTime now) {
        if (v.getStatus() == VehicleStatus.HORS_SERVICE) {
            alerts.add(FleetAlertResponse.builder()
                .id("out-of-service:" + v.getId())
                .severity(FleetAlertResponse.URGENT)
                .title("Véhicule hors service")
                .detail(label(v) + " est immobilisé et retiré des affectations possibles.")
                .time(iso(now))
                .read(false)
                .resourceType("VEHICLE")
                .resourceId(v.getId())
                .rule("VEHICLE_OUT_OF_SERVICE")
                .build());
        } else if (v.getStatus() == VehicleStatus.MAINTENANCE) {
            alerts.add(FleetAlertResponse.builder()
                .id("maintenance:" + v.getId())
                .severity(FleetAlertResponse.ATTENTION)
                .title("Véhicule en maintenance")
                .detail(label(v) + " est en atelier et indisponible pour la période.")
                .time(iso(now))
                .read(false)
                .resourceType("VEHICLE")
                .resourceId(v.getId())
                .rule("VEHICLE_MAINTENANCE")
                .build());
        }
    }

    private void addConditionAlert(List<FleetAlertResponse> alerts, Vehicle v, LocalDateTime now) {
        if (v.getCondition() != VehicleCondition.MAUVAIS) {
            return;
        }
        // Un engin en mauvais état mais encore marqué disponible est le cas qui
        // mérite l'alerte : il peut être affecté alors qu'il ne devrait pas.
        boolean stillBookable = v.getStatus() == VehicleStatus.DISPONIBLE
            || v.getStatus() == VehicleStatus.RESERVE;

        alerts.add(FleetAlertResponse.builder()
            .id("condition:" + v.getId())
            .severity(stillBookable ? FleetAlertResponse.URGENT : FleetAlertResponse.ATTENTION)
            .title("État dégradé")
            .detail(label(v) + " est en mauvais état"
                + (stillBookable
                    ? " alors qu'il reste affectable : intervention à programmer."
                    : ", intervention à programmer."))
            .time(iso(now))
            .read(false)
            .resourceType("VEHICLE")
            .resourceId(v.getId())
            .rule("VEHICLE_CONDITION_BAD")
            .build());
    }

    /**
     * Location d'un engin externe arrivée ou arrivant à échéance.
     *
     * Échue, la location continue de courir chez le prestataire, souvent à un
     * tarif majoré, et l'engin ne devrait plus être affecté : c'est urgent. Dans
     * la fenêtre de préavis, il reste le temps de décider.
     */
    private void addRentalContractAlert(List<FleetAlertResponse> alerts, Vehicle v, LocalDateTime now) {
        if (v.getOwnership() != VehicleOwnership.EXTERNE || v.getContractEndDate() == null) {
            return;
        }
        long daysLeft = ChronoUnit.DAYS.between(now.toLocalDate(), v.getContractEndDate());
        if (daysLeft > CONTRACT_WARNING_DAYS) {
            return;
        }

        String provider = v.getOwnerCompany() == null ? "le prestataire" : v.getOwnerCompany();
        String detail;
        if (daysLeft < 0) {
            detail = "La location de " + label(v) + " auprès de " + provider + " a pris fin il y a "
                + days(-daysLeft) + " : restituer l'engin ou prolonger le contrat.";
        } else if (daysLeft == 0) {
            detail = "La location de " + label(v) + " auprès de " + provider + " prend fin aujourd'hui.";
        } else {
            detail = "La location de " + label(v) + " auprès de " + provider + " prend fin dans "
                + days(daysLeft) + ".";
        }

        alerts.add(FleetAlertResponse.builder()
            .id("rental-contract:" + v.getId())
            .severity(daysLeft < 0 ? FleetAlertResponse.URGENT : FleetAlertResponse.ATTENTION)
            .title(daysLeft < 0 ? "Location échue" : "Fin de location proche")
            .detail(detail)
            .time(iso(now))
            .read(false)
            .resourceType("VEHICLE")
            .resourceId(v.getId())
            .rule("VEHICLE_RENTAL_CONTRACT_END")
            .build());
    }

    /**
     * Assurance, visite technique ou autre document échu, ou qui le sera sous
     * 30 jours. Un document renouvelé n'alerte plus, ni un engin retiré du parc.
     */
    private void addDocumentAlerts(List<FleetAlertResponse> alerts, LocalDateTime now) {
        LocalDate today = now.toLocalDate();
        List<VehicleDocument> documents = documentRepository.findAll().stream()
            .filter(d -> d.getVehicle().getArchivedAt() == null).toList();
        Map<String, VehicleDocumentStatus> statuses = VehicleDocumentRules.statuses(documents, today);
        for (VehicleDocument d : documents) {
            VehicleDocumentStatus status = statuses.get(d.getId());
            if (status != VehicleDocumentStatus.EXPIRE && status != VehicleDocumentStatus.EXPIRE_BIENTOT) {
                continue;
            }
            boolean expired = status == VehicleDocumentStatus.EXPIRE;
            long daysLeft = ChronoUnit.DAYS.between(today, d.getExpiryDate());
            String when = expired ? "échéance dépassée depuis " + days(-daysLeft)
                : daysLeft == 0 ? "dernier jour de validité aujourd'hui" : "échéance dans " + days(daysLeft);
            alerts.add(FleetAlertResponse.builder()
                .id("document:" + d.getId())
                .severity(expired ? FleetAlertResponse.URGENT : FleetAlertResponse.ATTENTION)
                .title(expired ? "Document expiré" : "Document à renouveler")
                .detail(d.title() + " de " + label(d.getVehicle()) + " : " + when
                    + " (" + d.getExpiryDate().format(DAY) + ").")
                .time(iso(now))
                .read(false)
                .resourceType("VEHICLE")
                .resourceId(d.getVehicle().getId())
                .rule("VEHICLE_DOCUMENT_EXPIRY")
                .build());
        }
    }

    /** Incidents à traiter. À l'atelier, l'alerte de maintenance de l'engin prend le relais. */
    private void addIncidentAlerts(List<FleetAlertResponse> alerts, LocalDateTime now) {
        for (Incident i : incidentRepository.findByStatusNot(IncidentStatus.RESOLU)) {
            if (i.getStatus() != IncidentStatus.SIGNALE || i.getVehicle().isArchived()) {
                continue;
            }
            alerts.add(FleetAlertResponse.builder()
                .id("incident:" + i.getId())
                .severity(i.isImmobilized() ? FleetAlertResponse.URGENT : FleetAlertResponse.ATTENTION)
                .title("Incident à traiter : " + i.getType().getLabel().toLowerCase())
                .detail(label(i.getVehicle()) + (i.isImmobilized() ? ", à l'arrêt : " : " : ") + i.getDescription())
                .time(iso(now))
                .read(false)
                .resourceType("VEHICLE")
                .resourceId(i.getVehicle().getId())
                .rule("INCIDENT_OPEN")
                .build());
        }
    }

    /** Entretiens programmés échus, ou dans le dernier dixième de leur cycle. */
    /** Engin sorti de sa zone, d'après sa dernière position. */
    private void addZoneAlerts(List<FleetAlertResponse> alerts) {
        for (GpsTracker t : gpsTrackerRepository.findByVehicle_ArchivedAtIsNullOrderByVehicle_Code()) {
            if (!t.isOutsideZone()) {
                continue;
            }
            LocalDateTime at = LocalDateTime.ofInstant(t.getLastAt(), GpsService.ZONE);
            alerts.add(FleetAlertResponse.builder()
                .id("gps-zone:" + t.getVehicle().getId())
                .severity(FleetAlertResponse.URGENT)
                .title("Engin hors de sa zone")
                .detail(label(t.getVehicle()) + " : position relevée hors de la zone autorisée le "
                    + DAY.format(at) + " à " + at.format(DateTimeFormatter.ofPattern("HH:mm")) + ".")
                .time(iso(at))
                .read(false)
                .resourceType("VEHICLE")
                .resourceId(t.getVehicle().getId())
                .rule("GPS_ZONE")
                .build());
        }
    }

    private void addPlanAlerts(List<FleetAlertResponse> alerts, LocalDateTime now) {
        for (MaintenancePlan p : planRepository.findAll()) {
            if (p.getVehicle().isArchived() || !p.isDue() && !p.isSoon()) {
                continue;
            }
            List<String> left = new ArrayList<>();
            if (p.remainingKm() != null) left.add(remaining(p.remainingKm(), "km"));
            if (p.remainingHours() != null) left.add(remaining(p.remainingHours(), "h"));
            alerts.add(FleetAlertResponse.builder()
                .id("plan:" + p.getId())
                .severity(p.isDue() ? FleetAlertResponse.URGENT : FleetAlertResponse.ATTENTION)
                .title(p.isDue() ? "Entretien à faire" : "Entretien bientôt dû")
                .detail(p.getLabel() + " de " + label(p.getVehicle()) + " : " + String.join(", ", left) + ".")
                .time(iso(now))
                .read(false)
                .resourceType("VEHICLE")
                .resourceId(p.getVehicle().getId())
                .rule("MAINTENANCE_PLAN_DUE")
                .build());
        }
    }

    private static String remaining(int n, String unit) {
        return n > 0 ? "reste " + n + " " + unit : n == 0 ? "échéance atteinte" : "dépassé de " + -n + " " + unit;
    }

    private static String days(long n) {
        return n + (n > 1 ? " jours" : " jour");
    }

    /**
     * Mission qui dépasse sa période. Le titre dit ce qui manque : un départ,
     * un retour ou une validation, qui ne relèvent pas de la même personne.
     *
     * Si le même engin est attendu ailleurs, le retard devient urgent : le
     * départ suivant sera refusé tant que celui-ci n'est pas réglé.
     */
    private void addOverdueMissionAlert(List<FleetAlertResponse> alerts, Mission m, List<Mission> all,
                                        LocalDateTime now) {
        if (m.getEndDate() == null || m.getStatus().isFinished()) {
            return;
        }
        LocalDateTime deadline = m.getEndDate().plus(MISSION_OVERDUE_GRACE);
        if (!now.isAfter(deadline)) {
            return;
        }

        long daysLate = Duration.between(m.getEndDate(), now).toDays();
        String title = switch (m.getStatus()) {
            case EN_COURS -> "Retour en retard";
            case CONTROLE -> "Retour à valider";
            default -> "Départ jamais enregistré";
        };
        String vehicle = m.getVehicle() == null ? "" : " (" + m.getVehicle().getCode() + ")";
        Mission next = m.getStatus() == MissionStatus.AFFECTEE ? null : nextBooking(m, all, now);

        alerts.add(FleetAlertResponse.builder()
            .id("mission-overdue:" + m.getId())
            .severity(daysLate >= 3 || next != null ? FleetAlertResponse.URGENT : FleetAlertResponse.ATTENTION)
            .title(title)
            .detail("Mission " + m.getCode() + vehicle + " non clôturée, échéance dépassée de "
                + (daysLate <= 0 ? "moins d'un jour" : days(daysLate)) + "."
                + (next == null ? "" : " L'engin est attendu sur la mission " + next.getCode() + " le "
                    + next.getStartDate().format(DAY) + "."))
            .time(iso(now))
            .read(false)
            .resourceType("MISSION")
            .resourceId(m.getId())
            .rule("MISSION_OVERDUE")
            .build());
    }

    /** Prochaine mission du même engin qui part sous peu, ou aurait déjà dû partir. */
    private static Mission nextBooking(Mission late, List<Mission> all, LocalDateTime now) {
        if (late.getVehicle() == null) {
            return null;
        }
        return all.stream()
            .filter(o -> o.getStatus() == MissionStatus.AFFECTEE && o.getVehicle() != null
                && o.getStartDate() != null
                && o.getVehicle().getId().equals(late.getVehicle().getId())
                && !o.getStartDate().isAfter(now.plusDays(NEXT_BOOKING_DAYS)))
            .min(Comparator.comparing(Mission::getStartDate))
            .orElse(null);
    }

    /** Mission à venir dont l'engin est immobilisé : son départ sera refusé, il faut agir avant. */
    private void addBlockedMissionAlert(List<FleetAlertResponse> alerts, Mission m, LocalDateTime now) {
        Vehicle v = m.getVehicle();
        if (m.getStatus() != MissionStatus.AFFECTEE || v == null || m.getStartDate() == null
            || (v.getStatus() != VehicleStatus.MAINTENANCE && v.getStatus() != VehicleStatus.HORS_SERVICE)) {
            return;
        }
        boolean soon = !m.getStartDate().isAfter(now.plusDays(NEXT_BOOKING_DAYS));
        alerts.add(FleetAlertResponse.builder()
            .id("mission-blocked:" + m.getId())
            .severity(soon ? FleetAlertResponse.URGENT : FleetAlertResponse.ATTENTION)
            .title("Mission sans engin disponible")
            .detail("Mission " + m.getCode() + ", départ prévu le " + m.getStartDate().format(DAY) + " : l'engin "
                + v.getCode() + " est immobilisé. Changez l'engin ou annulez la mission.")
            .time(iso(now))
            .read(false)
            .resourceType("MISSION")
            .resourceId(m.getId())
            .rule("MISSION_VEHICLE_IMMOBILIZED")
            .build());
    }

    private void addDriverAvailabilityAlert(List<FleetAlertResponse> alerts, Driver d, LocalDateTime now) {
        if (d.getStatus() != DriverStatus.INDISPONIBLE) {
            return;
        }
        alerts.add(FleetAlertResponse.builder()
            .id("driver-unavailable:" + d.getId())
            .severity(FleetAlertResponse.INFO)
            .title("Conducteur indisponible")
            .detail(d.getName() + " est déclaré indisponible et ne peut pas être affecté.")
            .time(iso(now))
            .read(false)
            .resourceType("DRIVER")
            .resourceId(d.getId())
            .rule("DRIVER_UNAVAILABLE")
            .build());
    }

    /**
     * Permis expiré ou proche de l'être.
     *
     * Un permis expiré est urgent : le conducteur ne peut plus prendre de
     * mission, et l'affecter engage la responsabilité de l'entreprise. En amont,
     * la fenêtre de préavis laisse le temps d'organiser le renouvellement.
     */
    private void addLicenseAlert(List<FleetAlertResponse> alerts, Driver d, LocalDateTime now) {
        LocalDate expiry = d.getLicenseExpiryDate();
        if (expiry == null) {
            // Échéance non renseignée : le manque est remonté dans la synthèse
            // de flotte, pas transformé en alerte qui serait du bruit.
            return;
        }

        LocalDate today = now.toLocalDate();
        long daysLeft = ChronoUnit.DAYS.between(today, expiry);

        if (daysLeft < 0) {
            alerts.add(FleetAlertResponse.builder()
                .id("license-expired:" + d.getId())
                .severity(FleetAlertResponse.URGENT)
                .title("Permis expiré")
                .detail(d.getName() + " : permis expiré depuis " + Math.abs(daysLeft)
                    + " jour(s). Toute affectation est à suspendre.")
                .time(iso(now))
                .read(false)
                .resourceType("DRIVER")
                .resourceId(d.getId())
                .rule("LICENSE_EXPIRED")
                .build());
        } else if (daysLeft <= LICENSE_WARNING_DAYS) {
            alerts.add(FleetAlertResponse.builder()
                .id("license-expiring:" + d.getId())
                .severity(FleetAlertResponse.ATTENTION)
                .title("Permis bientôt expiré")
                .detail(d.getName() + " : permis valable encore " + daysLeft
                    + " jour(s), renouvellement à engager.")
                .time(iso(now))
                .read(false)
                .resourceType("DRIVER")
                .resourceId(d.getId())
                .rule("LICENSE_EXPIRING")
                .build());
        }
    }

    // ------------------------------------------------------------------
    // Utilitaires
    // ------------------------------------------------------------------

    /** Désignation d'usage si elle existe, code d'inventaire sinon. */
    private String label(Vehicle v) {
        if (v.getName() != null && !v.getName().isBlank()) {
            return v.getName() + " (" + v.getCode() + ")";
        }
        return v.getCode();
    }

    private String iso(LocalDateTime at) {
        return at.format(DateTimeFormatter.ISO_LOCAL_DATE_TIME);
    }

    private int severityRank(String severity) {
        return switch (severity) {
            case FleetAlertResponse.URGENT -> 0;
            case FleetAlertResponse.ATTENTION -> 1;
            default -> 2;
        };
    }
}
