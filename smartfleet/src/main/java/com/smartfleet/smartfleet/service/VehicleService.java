package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.repository.MaintenancePlanRepository;
import com.smartfleet.smartfleet.repository.IncidentRepository;
import com.smartfleet.smartfleet.dto.ArchiveVehicleRequest;
import com.smartfleet.smartfleet.dto.CreateVehicleRequest;
import com.smartfleet.smartfleet.dto.UpdateVehicleRequest;
import com.smartfleet.smartfleet.dto.VehicleResponse;
import com.smartfleet.smartfleet.entity.AuditEventType;
import com.smartfleet.smartfleet.entity.MaintenanceStatus;
import com.smartfleet.smartfleet.entity.MissionStatus;
import com.smartfleet.smartfleet.entity.Vehicle;
import com.smartfleet.smartfleet.entity.VehicleCondition;
import com.smartfleet.smartfleet.entity.VehicleOwnership;
import com.smartfleet.smartfleet.entity.VehicleStatus;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.ExpenseRepository;
import com.smartfleet.smartfleet.repository.GpsPositionRepository;
import com.smartfleet.smartfleet.repository.GpsTrackerRepository;
import com.smartfleet.smartfleet.repository.InspectionRepository;
import com.smartfleet.smartfleet.repository.MaintenanceRepository;
import com.smartfleet.smartfleet.repository.MissionRepository;
import com.smartfleet.smartfleet.repository.VehicleDocumentRepository;
import com.smartfleet.smartfleet.repository.VehicleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.Year;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/**
 * Parc d'engins : entrée, mise à jour de la fiche, retrait et suppression.
 *
 * Deux façons de faire sortir un engin du parc, qui ne se valent pas :
 * <ul>
 *   <li>le <b>retrait</b> ({@link #archiveVehicle}) le sort des listes et des
 *       affectations mais conserve son historique. C'est le cas normal : un
 *       engin qui a travaillé porte des missions, des contrôles et des coûts
 *       qui doivent rester dans les rapports ;</li>
 *   <li>la <b>suppression</b> ({@link #deleteVehicle}) efface la fiche. Elle
 *       n'est permise que pour un engin sans aucun historique, typiquement une
 *       erreur de saisie.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
@Transactional
public class VehicleService {

    /** Interventions qui immobilisent encore l'engin. */
    private static final List<MaintenanceStatus> OPEN_MAINTENANCE =
        List.of(MaintenanceStatus.PLANIFIEE, MaintenanceStatus.EN_COURS);

    private final VehicleRepository vehicleRepository;
    private final MissionRepository missionRepository;
    private final InspectionRepository inspectionRepository;
    private final MaintenanceRepository maintenanceRepository;
    private final ExpenseRepository expenseRepository;
    private final VehicleDocumentRepository documentRepository;
    private final AuditService auditService;
    private final ReferenceValues referenceValues;
    private final IncidentRepository incidentRepository;
    private final MaintenancePlanRepository planRepository;
    private final GpsTrackerRepository gpsTrackerRepository;
    private final GpsPositionRepository gpsPositionRepository;

    /* ================================================================== */
    /*  Lecture                                                           */
    /* ================================================================== */

    /*
     * Les méthodes publiques rendent la vue exposée, projetée dans la
     * transaction : le conducteur affecté est chargé paresseusement, et le
     * projeter après sa fermeture (open-in-view est désactivé) lèverait une
     * LazyInitializationException dès qu'un engin en porte un.
     */

    @Transactional(readOnly = true)
    public VehicleResponse getVehicle(String id) {
        return VehicleResponse.from(find(id));
    }

    /** Parc courant, ou parc complet avec les engins retirés. Trié par code. */
    @Transactional(readOnly = true)
    public List<VehicleResponse> getAllVehicles(boolean includeArchived) {
        List<Vehicle> vehicles = includeArchived
            ? vehicleRepository.findAll()
            : vehicleRepository.findByArchivedAtIsNull();
        return vehicles.stream()
            .sorted(Comparator.comparing(Vehicle::getCode, String.CASE_INSENSITIVE_ORDER))
            .map(VehicleResponse::from)
            .toList();
    }

    @Transactional(readOnly = true)
    public List<VehicleResponse> getAvailableVehicles() {
        return vehicleRepository.findByStatusAndArchivedAtIsNull(VehicleStatus.DISPONIBLE).stream()
            .map(VehicleResponse::from)
            .toList();
    }

    /* ================================================================== */
    /*  Écriture                                                          */
    /* ================================================================== */

    public VehicleResponse createVehicle(CreateVehicleRequest request, String actorId) {
        String code = normalizeCode(request.getCode());
        String plate = normalizePlate(request.getLicensePlate());
        assertCodeFree(code, null);
        assertPlateFree(plate, null);

        int hours = request.getInitialEngineHours() == null ? 0 : request.getInitialEngineHours();

        Vehicle vehicle = Vehicle.builder()
            .code(code)
            .licensePlate(plate)
            .status(VehicleStatus.DISPONIBLE)
            .initialKm(request.getInitialKm())
            .currentKm(request.getInitialKm())
            .initialEngineHours(hours)
            .engineHours(hours)
            .fuelLevel(request.getFuelLevel())
            .build();
        applyDetails(vehicle, request);

        Vehicle saved = vehicleRepository.save(vehicle);
        auditService.log(actorId, AuditEventType.VEHICLE_CREATED, "Vehicle", saved.getId(),
            "Engin " + saved.getCode() + " ajouté au parc");
        return VehicleResponse.from(saved);
    }

    public VehicleResponse updateVehicle(String id, UpdateVehicleRequest request, String actorId) {
        Vehicle vehicle = find(id);
        if (vehicle.isArchived()) {
            throw new BusinessException("VEHICLE_ARCHIVED",
                "L'engin " + vehicle.getCode() + " est retiré du parc : remettez-le au parc avant de modifier sa fiche.",
                409);
        }

        String code = normalizeCode(request.getCode());
        String plate = normalizePlate(request.getLicensePlate());
        assertCodeFree(code, id);
        assertPlateFree(plate, id);

        // Les habilitations des conducteurs portent sur le type d'engin : le
        // changer sous une mission engagée rendrait l'affectation irrégulière
        // après coup, sans que personne ne l'ait décidé.
        String newType = request.getType().trim();
        if (!newType.equalsIgnoreCase(vehicle.getType()) && hasOpenMission(id)) {
            throw new BusinessException("VEHICLE_IN_USE",
                "L'engin " + vehicle.getCode() + " est engagé sur une mission : son type ne peut pas changer avant la clôture.",
                409);
        }

        vehicle.setCode(code);
        vehicle.setLicensePlate(plate);
        applyDetails(vehicle, request);

        Vehicle saved = vehicleRepository.save(vehicle);
        auditService.log(actorId, AuditEventType.VEHICLE_UPDATED, "Vehicle", saved.getId(),
            "Fiche de l'engin " + saved.getCode() + " modifiée");
        return VehicleResponse.from(saved);
    }

    public VehicleResponse archiveVehicle(String id, ArchiveVehicleRequest request, String actorId) {
        Vehicle vehicle = find(id);
        if (vehicle.isArchived()) {
            throw new BusinessException("VEHICLE_ALREADY_ARCHIVED",
                "L'engin " + vehicle.getCode() + " est déjà retiré du parc.", 409);
        }
        if (hasOpenMission(id)) {
            throw new BusinessException("VEHICLE_IN_USE",
                "L'engin " + vehicle.getCode() + " a une mission planifiée ou en cours : "
                    + "clôturez-la avant de le retirer du parc.",
                409);
        }
        if (!maintenanceRepository.findByVehicle_IdAndStatusIn(id, OPEN_MAINTENANCE).isEmpty()) {
            throw new BusinessException("VEHICLE_IN_WORKSHOP",
                "L'engin " + vehicle.getCode() + " a une intervention d'atelier ouverte : "
                    + "terminez-la ou annulez-la avant de le retirer du parc.",
                409);
        }

        ArchiveVehicleRequest r = request == null ? new ArchiveVehicleRequest() : request;
        int exitKm = readingNotBelow(r.getExitKm(), vehicle.getCurrentKm(), "kilométrage");
        int exitHours = readingNotBelow(r.getExitEngineHours(), vehicle.getEngineHours(), "heures moteur");

        vehicle.setExitKm(exitKm);
        vehicle.setExitEngineHours(exitHours);
        vehicle.setCurrentKm(exitKm);
        vehicle.setEngineHours(exitHours);
        vehicle.setArchiveReason(Labels.clean(r.getReason()));
        vehicle.setArchivedAt(LocalDateTime.now());
        // Un engin retiré n'est plus affectable : le statut le dit aussi, pour
        // les écrans et requêtes qui filtrent sur lui plutôt que sur le retrait.
        vehicle.setStatus(VehicleStatus.HORS_SERVICE);
        vehicle.setAssignedDriver(null);

        Vehicle saved = vehicleRepository.save(vehicle);
        auditService.log(actorId, AuditEventType.VEHICLE_ARCHIVED, "Vehicle", saved.getId(),
            "Engin " + saved.getCode() + " retiré du parc"
                + (saved.getArchiveReason() == null ? "" : " : " + saved.getArchiveReason()));
        return VehicleResponse.from(saved);
    }

    /** Annule un retrait, par exemple décidé par erreur ou pour un engin à nouveau loué. */
    public VehicleResponse restoreVehicle(String id, String actorId) {
        Vehicle vehicle = find(id);
        if (!vehicle.isArchived()) {
            throw new BusinessException("VEHICLE_NOT_ARCHIVED",
                "L'engin " + vehicle.getCode() + " fait déjà partie du parc.", 409);
        }

        vehicle.setArchivedAt(null);
        vehicle.setArchiveReason(null);
        vehicle.setExitKm(null);
        vehicle.setExitEngineHours(null);
        vehicle.setStatus(VehicleStatus.DISPONIBLE);

        Vehicle saved = vehicleRepository.save(vehicle);
        auditService.log(actorId, AuditEventType.VEHICLE_RESTORED, "Vehicle", saved.getId(),
            "Engin " + saved.getCode() + " remis au parc");
        return VehicleResponse.from(saved);
    }

    /** Suppression définitive, réservée aux fiches sans aucun historique. */
    public void deleteVehicle(String id, String actorId) {
        Vehicle vehicle = find(id);

        long missions = missionRepository.countByVehicle_Id(id);
        long inspections = inspectionRepository.countByVehicle_Id(id);
        long maintenances = maintenanceRepository.countByVehicle_Id(id);
        long expenses = expenseRepository.countByVehicle_Id(id);
        long documents = documentRepository.countByVehicle_Id(id);
        long incidents = incidentRepository.countByVehicle_Id(id);

        if (missions + inspections + maintenances + expenses + documents + incidents > 0) {
            List<String> parts = new ArrayList<>();
            if (missions > 0) parts.add(plural(missions, "mission", "missions"));
            if (inspections > 0) parts.add(plural(inspections, "contrôle", "contrôles"));
            if (maintenances > 0) parts.add(plural(maintenances, "intervention", "interventions"));
            if (expenses > 0) parts.add(plural(expenses, "dépense", "dépenses"));
            if (documents > 0) parts.add(plural(documents, "document", "documents"));
            if (incidents > 0) parts.add(plural(incidents, "incident", "incidents"));
            throw new BusinessException("VEHICLE_HAS_HISTORY",
                "L'engin " + vehicle.getCode() + " a un historique (" + String.join(", ", parts)
                    + ") : retirez-le du parc pour le conserver dans les rapports.",
                409);
        }

        // Un entretien programmé jamais déclenché n'est pas un historique.
        planRepository.deleteAll(planRepository.findByVehicle_Id(id));
        // Un trajet GPS non plus : il s'efface de lui-même au bout de 90 jours.
        gpsPositionRepository.deleteByVehicle(id);
        gpsTrackerRepository.findByVehicle_Id(id).ifPresent(gpsTrackerRepository::delete);
        vehicleRepository.delete(vehicle);
        auditService.log(actorId, AuditEventType.VEHICLE_DELETED, "Vehicle", id,
            "Engin " + vehicle.getCode() + " (" + vehicle.getLicensePlate() + ") supprimé");
    }

    /* ================================================================== */
    /*  Règles de la fiche                                                */
    /* ================================================================== */

    /**
     * Recopie la partie descriptive de la fiche et en vérifie la cohérence.
     *
     * Les champs propres à la location sont effacés pour un engin interne : on
     * ne veut pas d'un tarif ou d'un prestataire résiduel, oublié lors d'un
     * passage d'externe à interne, qui ressortirait plus tard dans les coûts.
     */
    private void applyDetails(Vehicle vehicle, UpdateVehicleRequest r) {
        vehicle.setType(r.getType().trim());
        vehicle.setName(Labels.clean(r.getName()));
        vehicle.setBrand(referenceValues.brand(r.getBrand(), vehicle.getId()));
        vehicle.setModel(Labels.clean(r.getModel()));
        vehicle.setSite(referenceValues.site(r.getSite(), vehicle.getId()));

        Integer year = r.getManufactureYear();
        if (year != null && year > Year.now().getValue() + 1) {
            throw new BusinessException("VEHICLE_YEAR_INVALID",
                "L'année " + year + " est dans le futur.", 400);
        }
        vehicle.setManufactureYear(year);

        if (r.getCondition() != null && !r.getCondition().isBlank()) {
            vehicle.setCondition(VehicleCondition.from(r.getCondition()));
        } else if (vehicle.getCondition() == null) {
            vehicle.setCondition(VehicleCondition.BON);
        }

        VehicleOwnership ownership = r.getOwnership() == null ? VehicleOwnership.INTERNE : r.getOwnership();
        vehicle.setOwnership(ownership);

        if (ownership == VehicleOwnership.INTERNE) {
            vehicle.setOwnerCompany(null);
            vehicle.setContractReference(null);
            vehicle.setContractStartDate(null);
            vehicle.setContractEndDate(null);
            vehicle.setRentalRate(null);
            vehicle.setRentalRateUnit(null);
            vehicle.setFuelPaidBy(null);
            vehicle.setMaintenancePaidBy(null);
            return;
        }

        String provider = referenceValues.provider(r.getOwnerCompany(), vehicle.getId());
        if (provider == null) {
            throw new BusinessException("VEHICLE_PROVIDER_REQUIRED",
                "Un engin externe doit indiquer le prestataire qui le loue.", 400);
        }
        if (r.getContractStartDate() != null && r.getContractEndDate() != null
            && r.getContractEndDate().isBefore(r.getContractStartDate())) {
            throw new BusinessException("VEHICLE_CONTRACT_DATES_INVALID",
                "La fin de location précède son début.", 400);
        }
        if (r.getRentalRate() != null && r.getRentalRateUnit() == null) {
            throw new BusinessException("VEHICLE_RATE_UNIT_REQUIRED",
                "Précisez si le tarif de location est journalier ou horaire.", 400);
        }

        vehicle.setOwnerCompany(provider);
        vehicle.setContractReference(Labels.clean(r.getContractReference()));
        vehicle.setContractStartDate(r.getContractStartDate());
        vehicle.setContractEndDate(r.getContractEndDate());
        vehicle.setRentalRate(r.getRentalRate());
        vehicle.setRentalRateUnit(r.getRentalRate() == null ? null : r.getRentalRateUnit());
        vehicle.setFuelPaidBy(r.getFuelPaidBy());
        vehicle.setMaintenancePaidBy(r.getMaintenancePaidBy());
    }

    private Vehicle find(String id) {
        return vehicleRepository.findById(id)
            .orElseThrow(() -> new BusinessException("VEHICLE_NOT_FOUND", "Engin non trouvé", 404));
    }

    private boolean hasOpenMission(String vehicleId) {
        return missionRepository.existsByVehicle_IdAndStatusNotIn(vehicleId, MissionStatus.FINISHED);
    }

    private void assertCodeFree(String code, String selfId) {
        vehicleRepository.findAll().stream()
            .filter(v -> codeKey(v.getCode()).equals(codeKey(code)))
            .filter(v -> !v.getId().equals(selfId))
            .findFirst()
            .ifPresent(v -> {
                throw new BusinessException("VEHICLE_CODE_EXISTS",
                    "Le code " + code + " est déjà utilisé" + archivedHint(v) + ".", 409);
            });
    }

    private void assertPlateFree(String plate, String selfId) {
        vehicleRepository.findAll().stream()
            .filter(v -> Labels.key(v.getLicensePlate()).equals(Labels.key(plate)))
            .filter(v -> !v.getId().equals(selfId))
            .findFirst()
            .ifPresent(v -> {
                throw new BusinessException("VEHICLE_PLATE_EXISTS",
                    "L'immatriculation " + plate + " est déjà utilisée par l'engin " + v.getCode()
                        + archivedHint(v) + ".", 409);
            });
    }

    /** Un doublon avec un engin retiré surprend : le dire évite de le chercher dans la flotte. */
    private static String archivedHint(Vehicle v) {
        return v.isArchived() ? " (engin retiré du parc)" : "";
    }

    /**
     * Un compteur ne recule pas. Une valeur absente reprend le compteur actuel.
     */
    private static int readingNotBelow(Integer reading, Integer current, String label) {
        int base = current == null ? 0 : current;
        if (reading == null) {
            return base;
        }
        if (reading < base) {
            throw new BusinessException("VEHICLE_COUNTER_BACKWARDS",
                "Relevé de sortie incohérent : " + label + " " + reading
                    + " inférieur au compteur actuel (" + base + ").", 400);
        }
        return reading;
    }

    /** « P-011 », « P 011 » et « P_011 » sont le même code. */
    private static String codeKey(String code) {
        return normalizeCode(code).replaceAll("[\\s_-]+", "-");
    }

    /** Codes d'inventaire en majuscules : « p-011 » et « P-011 » désignent le même engin. */
    static String normalizeCode(String code) {
        return code.trim().toUpperCase(Locale.ROOT);
    }

    /** Immatriculation en majuscules, espaces multiples réduits. */
    static String normalizePlate(String plate) {
        return plate.trim().replaceAll("\\s+", " ").toUpperCase(Locale.ROOT);
    }


    private static String plural(long n, String one, String many) {
        return n + " " + (n > 1 ? many : one);
    }
}
