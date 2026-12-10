package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.dto.MissionReadingRequest;
import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.exception.ConflictException;
import com.smartfleet.smartfleet.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Transactional
public class MissionService {

    private static final DateTimeFormatter ISO = DateTimeFormatter.ISO_LOCAL_DATE_TIME;

    private final MissionRepository missionRepository;
    private final VehicleRepository vehicleRepository;
    private final DriverRepository driverRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;
    private final InspectionService inspectionService;
    private final MaintenanceService maintenanceService;
    private final InspectionRepository inspectionRepository;
    private final MaintenanceRepository maintenanceRepository;

    /* ================================================================== */
    /*  ANTI-OVERBOOKING - le backend est la seule source de verite.      */
    /* ================================================================== */

    /**
     * Refuse toute affectation qui chevauche une mission active du meme engin
     * ou du meme conducteur. Appele a la creation ET a la reaffectation, donc
     * impossible a contourner meme par un appel HTTP direct.
     */
    public void assertNoOverlap(String vehicleId, String driverId,
                                LocalDateTime start, LocalDateTime end,
                                String excludedMissionId) {
        if (start == null || end == null) {
            throw new BusinessException("INVALID_PERIOD", "Dates de mission obligatoires", 400);
        }
        if (end.isBefore(start)) {
            throw new BusinessException("INVALID_PERIOD",
                "La date de fin doit etre posterieure a la date de debut", 400);
        }

        List<Mission> vehicleOverlaps =
            missionRepository.findVehicleOverlaps(vehicleId, start, end, excludedMissionId);
        if (!vehicleOverlaps.isEmpty()) {
            String label = vehicleRepository.findById(vehicleId)
                .map(Vehicle::getCode).orElse(vehicleId);
            throw new ConflictException(
                "VEHICLE_OVERBOOKED",
                "L'engin " + label + " est deja affecte sur cette periode.",
                vehicleOverlaps.stream().map(this::toConflictDetail).toList(),
                findAlternatives(vehicleId, start, end));
        }

        List<Mission> driverOverlaps =
            missionRepository.findDriverOverlaps(driverId, start, end, excludedMissionId);
        if (!driverOverlaps.isEmpty()) {
            String label = driverRepository.findById(driverId)
                .map(Driver::getName).orElse(driverId);
            throw new ConflictException(
                "DRIVER_OVERBOOKED",
                "Le conducteur " + label + " est deja affecte sur cette periode.",
                driverOverlaps.stream().map(this::toConflictDetail).toList(),
                List.of());
        }
    }

    /** Engins du meme type reellement libres sur la periode (suggestions). */
    @Transactional(readOnly = true)
    public List<ConflictException.AlternativeVehicle> findAlternatives(String excludedVehicleId,
                                                                       LocalDateTime start,
                                                                       LocalDateTime end) {
        String wantedType = vehicleRepository.findById(excludedVehicleId)
            .map(Vehicle::getType).orElse(null);
        List<String> busy = missionRepository.findBusyVehicleIds(start, end);

        return vehicleRepository.findByArchivedAtIsNull().stream()
            .filter(v -> !v.getId().equals(excludedVehicleId))
            .filter(v -> !busy.contains(v.getId()))
            .filter(v -> v.getStatus() == VehicleStatus.DISPONIBLE)
            .filter(v -> wantedType == null || wantedType.equals(v.getType()))
            .map(v -> new ConflictException.AlternativeVehicle(
                v.getId(), v.getCode(), v.getType(), v.getStatus().name()))
            .toList();
    }

    @Transactional(readOnly = true)
    public boolean isVehicleAvailable(String vehicleId, LocalDateTime start, LocalDateTime end) {
        return missionRepository.findVehicleOverlaps(vehicleId, start, end, null).isEmpty();
    }

    /** Engins affectables sur une periode donnee (alimente le wizard). */
    @Transactional(readOnly = true)
    public List<Vehicle> getAvailableVehicles(LocalDateTime start, LocalDateTime end) {
        List<String> busy = missionRepository.findBusyVehicleIds(start, end);
        return vehicleRepository.findByArchivedAtIsNull().stream()
            .filter(v -> !busy.contains(v.getId()))
            .filter(v -> v.getStatus() != VehicleStatus.MAINTENANCE
                      && v.getStatus() != VehicleStatus.HORS_SERVICE)
            .toList();
    }

    /** Conducteurs affectables sur une periode donnee. */
    @Transactional(readOnly = true)
    public List<Driver> getAvailableDrivers(LocalDateTime start, LocalDateTime end) {
        return driverRepository.findAll().stream()
            .filter(d -> missionRepository.findDriverOverlaps(d.getId(), start, end, null).isEmpty())
            .filter(d -> d.getStatus() != DriverStatus.INDISPONIBLE)
            .toList();
    }

    private ConflictException.ConflictDetail toConflictDetail(Mission m) {
        return new ConflictException.ConflictDetail(
            m.getId(), m.getCode(), m.getSite(),
            m.getStartDate().format(ISO), m.getEndDate().format(ISO),
            m.getStatus().name());
    }

    /* ================================================================== */
    /*  Cycle de vie de la mission                                        */
    /* ================================================================== */

    public Mission createMission(String vehicleId, String driverId,
                                 LocalDateTime startDate, LocalDateTime endDate,
                                 String site, String client, Long budget, String actorId) {
        Vehicle vehicle = vehicleRepository.findById(vehicleId)
            .orElseThrow(() -> new BusinessException("VEHICLE_NOT_FOUND", "Engin non trouve", 404));
        Driver driver = driverRepository.findById(driverId)
            .orElseThrow(() -> new BusinessException("DRIVER_NOT_FOUND", "Conducteur non trouve", 404));

        if (vehicle.isArchived()) {
            throw new BusinessException("VEHICLE_ARCHIVED",
                "L'engin " + vehicle.getCode() + " est retire du parc et ne peut plus etre affecte", 409);
        }
        if (vehicle.getStatus() == VehicleStatus.MAINTENANCE
            || vehicle.getStatus() == VehicleStatus.HORS_SERVICE) {
            throw new BusinessException("VEHICLE_UNAVAILABLE",
                "L'engin " + vehicle.getCode() + " est indisponible (" + vehicle.getStatus() + ")", 409);
        }

        assertNoOverlap(vehicleId, driverId, startDate, endDate, null);

        Mission mission = Mission.builder()
            .code(nextCode())
            .vehicle(vehicle)
            .driver(driver)
            .startDate(startDate)
            .endDate(endDate)
            .site(site)
            .client(client)
            .budget(budget)
            .status(MissionStatus.AFFECTEE)
            .build();

        Mission saved = missionRepository.save(mission);

        vehicle.setStatus(VehicleStatus.RESERVE);
        vehicleRepository.save(vehicle);
        driver.setStatus(DriverStatus.RESERVE);
        driverRepository.save(driver);

        auditService.log(actorId, AuditEventType.MISSION_CREATED, "Mission", saved.getId(),
            "Mission " + saved.getCode() + " creee sur " + site);
        return saved;
    }

    private String nextCode() {
        return "MS-" + String.format("%04d", missionRepository.count() + 1);
    }

    @Transactional(readOnly = true)
    public Optional<Mission> getMissionById(String id) {
        return missionRepository.findById(id);
    }

    private Mission require(String id) {
        return missionRepository.findById(id)
            .orElseThrow(() -> new BusinessException("MISSION_NOT_FOUND", "Mission non trouvee", 404));
    }

    @Transactional(readOnly = true)
    public List<Mission> getAllMissions() {
        return missionRepository.findAll();
    }

    /**
     * Missions du conducteur connecte. Le principal de securite porte
     * l'identifiant utilisateur, pas l'email : on resout donc le compte puis
     * le conducteur correspondant (par relation user, sinon par email).
     */
    @Transactional(readOnly = true)
    public List<Mission> getDriverMissions(String userId) {
        var user = userRepository.findById(userId).orElse(null);
        if (user == null) return List.of();

        return missionRepository.findAll().stream()
            .filter(m -> isDriverOf(m.getDriver(), user))
            .toList();
    }

    public Mission assignDriver(String missionId, String driverId, String actorId) {
        Mission mission = require(missionId);
        Driver driver = driverRepository.findById(driverId)
            .orElseThrow(() -> new BusinessException("DRIVER_NOT_FOUND", "Conducteur non trouve", 404));

        assertNoOverlap(mission.getVehicle().getId(), driverId,
            mission.getStartDate(), mission.getEndDate(), missionId);

        mission.setDriver(driver);
        mission.setStatus(MissionStatus.AFFECTEE);
        driver.setStatus(DriverStatus.RESERVE);
        driverRepository.save(driver);

        auditService.log(actorId, AuditEventType.MISSION_ASSIGNED, "Mission", missionId,
            "Conducteur " + driver.getName() + " affecte");
        return missionRepository.save(mission);
    }

    // ------------------------------------------------------------------
    // Appartenance : un conducteur n'agit que sur ses propres missions
    // ------------------------------------------------------------------

    /** Un conducteur est relié à son compte par la relation, sinon par l'email. */
    private static boolean isDriverOf(Driver d, User user) {
        if (d == null || user == null) return false;
        if (d.getUser() != null && user.getId().equals(d.getUser().getId())) return true;
        return d.getEmail() != null && d.getEmail().equalsIgnoreCase(user.getEmail());
    }

    private static BusinessException notYourMission() {
        return new BusinessException("MISSION_NOT_ASSIGNED_TO_YOU",
            "Cette mission n'est pas affectée à votre compte.", 403);
    }

    /**
     * Refuse l'accès si la mission n'est pas celle du conducteur connecté.
     *
     * Le rôle CONDUCTEUR ne suffit pas : sans cette vérification, n'importe
     * quel conducteur pouvait déclarer le départ ou le retour de la mission
     * d'un autre et en fausser les compteurs.
     */
    @Transactional(readOnly = true)
    public void assertAssignedToDriver(String missionId, String userId) {
        Mission mission = require(missionId);
        User user = userRepository.findById(userId).orElseThrow(MissionService::notYourMission);
        if (!isDriverOf(mission.getDriver(), user)) {
            throw notYourMission();
        }
    }

    /**
     * Un conducteur ne contrôle que l'engin de sa mission en cours.
     *
     * Un contrôle critique immobilise l'engin : laisser un conducteur en
     * déclarer un sur n'importe quel engin du parc lui permettrait d'arrêter
     * celui d'un autre chantier.
     */
    @Transactional(readOnly = true)
    public void assertDriverCanInspect(String vehicleId, String missionId, String userId) {
        if (missionId == null || missionId.isBlank()) {
            throw new BusinessException("MISSION_REQUIRED",
                "Un contrôle conducteur se rattache à votre mission.", 400);
        }
        assertAssignedToDriver(missionId, userId);
        Mission mission = require(missionId);
        if (mission.getStatus() == MissionStatus.CLOTUREE) {
            throw new BusinessException("INVALID_STATE", "Cette mission est clôturée.", 409);
        }
        if (!mission.getVehicle().getId().equals(vehicleId)) {
            throw new BusinessException("VEHICLE_MISMATCH",
                "L'engin contrôlé n'est pas celui de votre mission.", 400);
        }
    }

    // ------------------------------------------------------------------
    // Départ, retour, validation (CDC §5.3 et §5.4)
    // ------------------------------------------------------------------

    /**
     * Issue d'un départ.
     *
     * @param blocked vrai si le contrôle avant départ est bloquant : le
     *        contrôle est enregistré et l'engin immobilisé, mais la mission
     *        reste affectée. Ce n'est pas une exception : elle annulerait aussi
     *        l'enregistrement du contrôle et l'immobilisation.
     */
    public record DepartureResult(Mission mission, Inspection inspection, boolean blocked, String reason) {
    }

    /** Départ, saisi par le conducteur : relevé et contrôle avant départ. */
    public DepartureResult startMission(String id, MissionReadingRequest reading, String actorId) {
        Mission mission = require(id);
        if (mission.getStatus() != MissionStatus.AFFECTEE) {
            throw new BusinessException("INVALID_STATE",
                "Seule une mission affectée peut démarrer (état actuel : " + mission.getStatus() + ")", 409);
        }
        Vehicle v = mission.getVehicle();
        if (v.getStatus() == VehicleStatus.MAINTENANCE || v.getStatus() == VehicleStatus.HORS_SERVICE) {
            throw new BusinessException("VEHICLE_UNAVAILABLE",
                "L'engin " + v.getCode() + " est immobilisé (" + v.getStatus()
                    + ") : le départ n'est pas possible. Prévenez votre chef de projet.", 409);
        }
        requireNotBelow("Le kilométrage", reading.getKm(), v.getCurrentKm(), "le dernier relevé de l'engin", "km");
        requireNotBelow("Les heures moteur", reading.getEngineHours(), v.getEngineHours(),
            "le dernier relevé de l'engin", "h");
        requireAnomalyIfFault(reading);

        Inspection check = recordCheck(mission, InspectionType.AVANT_DEPART, reading, actorId);
        if (check.getResult() == InspectionResult.CRITIQUE) {
            // Le service des contrôles a immobilisé l'engin et ouvert
            // l'intervention : l'engin ne part pas.
            return new DepartureResult(mission, check, true,
                "Contrôle avant départ bloquant (" + faultsOf(check) + ") : l'engin " + v.getCode()
                    + " est immobilisé et une intervention est ouverte. Le départ n'est pas enregistré ;"
                    + " prévenez votre chef de projet.");
        }

        mission.setStatus(MissionStatus.EN_COURS);
        mission.setDepartureKm(reading.getKm());
        mission.setDepartureEngineHours(reading.getEngineHours());
        mission.setDepartureFuel(reading.getFuel());

        v.setStatus(VehicleStatus.EN_MISSION);
        v.setCurrentKm(reading.getKm());
        v.setEngineHours(reading.getEngineHours());
        v.setFuelLevel(reading.getFuel());
        vehicleRepository.save(v);

        Driver d = mission.getDriver();
        d.setStatus(DriverStatus.EN_MISSION);
        driverRepository.save(d);

        auditService.log(actorId, AuditEventType.MISSION_STARTED, "Mission", id,
            "Depart enregistre (" + reading.getKm() + " km, controle " + check.getResult() + ")");
        return new DepartureResult(missionRepository.save(mission), check, false, null);
    }

    /**
     * Retour, saisi par le conducteur : relevé et contrôle de retour. La
     * mission passe en contrôle, en attente de validation par le gestionnaire.
     *
     * Un contrôle de retour bloquant immobilise l'engin et ouvre son
     * intervention tout de suite, sans attendre la validation : l'engin ne
     * doit pas pouvoir être réaffecté entre-temps.
     */
    public Mission endMission(String id, MissionReadingRequest reading, String actorId) {
        Mission mission = require(id);
        if (mission.getStatus() != MissionStatus.EN_COURS) {
            throw new BusinessException("INVALID_STATE",
                "Seule une mission en cours peut être retournée (état actuel : " + mission.getStatus() + ")", 409);
        }
        requireNotBelow("Le kilométrage de retour", reading.getKm(), mission.getDepartureKm(), "celui du départ", "km");
        requireNotBelow("Les heures moteur au retour", reading.getEngineHours(),
            mission.getDepartureEngineHours(), "celles du départ", "h");
        requireAnomalyIfFault(reading);

        mission.setStatus(MissionStatus.CONTROLE);
        mission.setArrivalKm(reading.getKm());
        mission.setArrivalEngineHours(reading.getEngineHours());
        mission.setArrivalFuel(reading.getFuel());

        Vehicle v = mission.getVehicle();
        v.setStatus(VehicleStatus.CONTROLE);
        v.setCurrentKm(reading.getKm());
        v.setEngineHours(reading.getEngineHours());
        v.setFuelLevel(reading.getFuel());
        vehicleRepository.save(v);
        Mission saved = missionRepository.save(mission);

        Inspection check = recordCheck(saved, InspectionType.APRES_MISSION, reading, actorId);
        auditService.log(actorId, AuditEventType.MISSION_RETURNED, "Mission", id,
            "Retour enregistre (" + reading.getKm() + " km, controle " + check.getResult() + ")");
        return saved;
    }

    /** Validation du retour par ADMIN/GESTIONNAIRE : clôture ou maintenance. */
    public Mission validateReturn(String id, boolean conform, String actorId) {
        return validateReturn(id, conform, null, actorId);
    }

    /**
     * Validation du retour par ADMIN/GESTIONNAIRE.
     *
     * Conforme : l'engin redevient disponible. Non conforme : une intervention
     * corrective est ouverte. Sans elle, l'engin restait « en maintenance » sans
     * rien à clôturer à l'atelier, donc sans aucun moyen d'être remis en service.
     */
    public Mission validateReturn(String id, boolean conform, String reason, String actorId) {
        Mission mission = require(id);
        if (mission.getStatus() != MissionStatus.CONTROLE) {
            throw new BusinessException("INVALID_STATE",
                "Seule une mission en contrôle peut être validée (état actuel : " + mission.getStatus() + ")", 409);
        }
        Vehicle v = mission.getVehicle();
        boolean inWorkshop = !maintenanceRepository
            .findByVehicle_IdAndStatusIn(v.getId(), List.of(MaintenanceStatus.PLANIFIEE, MaintenanceStatus.EN_COURS))
            .isEmpty();
        if (conform && inWorkshop) {
            throw new BusinessException("VEHICLE_IN_WORKSHOP",
                "L'engin " + v.getCode() + " a une intervention ouverte (contrôle bloquant) : il ne peut pas"
                    + " être remis en service. Envoyez-le en maintenance.", 409);
        }

        mission.setStatus(MissionStatus.CLOTUREE);
        if (conform) {
            v.setStatus(VehicleStatus.DISPONIBLE);
            vehicleRepository.save(v);
        } else if (!inWorkshop) {
            // Passe l'engin de CONTROLE à MAINTENANCE.
            maintenanceService.schedule(v.getId(), MaintenanceType.CORRECTIVE,
                describeReturnFault(mission, reason), null, null,
                userRepository.findById(actorId).orElse(null));
        }

        Driver d = mission.getDriver();
        d.setStatus(DriverStatus.DISPONIBLE);
        driverRepository.save(d);

        String detail = conform ? "Retour valide, mission cloturee"
            : "Engin envoye en maintenance" + (isBlank(reason) ? "" : " : " + reason.trim());
        auditService.log(actorId,
            conform ? AuditEventType.MISSION_VALIDATED : AuditEventType.MISSION_SENT_TO_MAINTENANCE,
            "Mission", id, detail);
        return missionRepository.save(mission);
    }

    private Inspection recordCheck(Mission mission, InspectionType type, MissionReadingRequest reading,
                                   String actorId) {
        MissionReadingRequest.Checklist c = reading.getChecklist();
        return inspectionService.record(mission.getVehicle().getId(), mission.getId(), type,
            c.getTyresOk(), c.getBrakesOk(), c.getLightsOk(), c.getBodyworkOk(),
            null, blankToNull(reading.getAnomaly()), reading.getKm(), null, actorId);
    }

    /** L'atelier doit savoir quoi regarder : un point en défaut sans description ne le dit pas. */
    private static void requireAnomalyIfFault(MissionReadingRequest reading) {
        if (reading.getChecklist().hasFault() && isBlank(reading.getAnomaly())) {
            throw new BusinessException("ANOMALY_REQUIRED",
                "Décrivez le défaut constaté : l'atelier doit savoir quoi regarder.", 400);
        }
    }

    /** Un compteur n'avance que dans un sens : une valeur plus basse est une erreur de saisie. */
    private static void requireNotBelow(String what, Integer value, Integer reference, String referenceLabel,
                                        String unit) {
        if (value != null && reference != null && value < reference) {
            throw new BusinessException("INVALID_COUNTER",
                what + " (" + value + " " + unit + ") ne peut pas être inférieur à " + referenceLabel
                    + " (" + reference + " " + unit + ").", 400);
        }
    }

    private String describeReturnFault(Mission mission, String reason) {
        StringBuilder sb = new StringBuilder("Retour de mission ").append(mission.getCode())
            .append(" jugé non conforme");
        if (!isBlank(reason)) {
            sb.append(" : ").append(reason.trim());
        }
        inspectionRepository.findByMission_IdOrderByCreatedAtDesc(mission.getId()).stream()
            .filter(i -> i.getType() == InspectionType.APRES_MISSION && !isBlank(i.getAnomaly()))
            .findFirst()
            .ifPresent(i -> sb.append(". Observation du conducteur : ").append(i.getAnomaly()));
        return sb.toString();
    }

    private static String faultsOf(Inspection i) {
        List<String> faults = new java.util.ArrayList<>();
        if (!Boolean.TRUE.equals(i.getTyresOk())) faults.add("pneus");
        if (!Boolean.TRUE.equals(i.getBrakesOk())) faults.add("freins");
        if (!Boolean.TRUE.equals(i.getLightsOk())) faults.add("éclairage");
        if (!Boolean.TRUE.equals(i.getBodyworkOk())) faults.add("carrosserie");
        return faults.isEmpty() ? "jugé bloquant" : String.join(", ", faults) + " en défaut";
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    private static String blankToNull(String s) {
        return isBlank(s) ? null : s.trim();
    }
}
