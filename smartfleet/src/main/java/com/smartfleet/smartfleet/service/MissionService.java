package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.dto.AvailabilityResponse;
import com.smartfleet.smartfleet.dto.DriverResponse;
import com.smartfleet.smartfleet.dto.MissionReadingRequest;
import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.exception.ConflictException;
import com.smartfleet.smartfleet.repository.*;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Service
@RequiredArgsConstructor
@Transactional
public class MissionService {

    private static final DateTimeFormatter ISO = DateTimeFormatter.ISO_LOCAL_DATE_TIME;
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final MissionRepository missionRepository;
    private final VehicleRepository vehicleRepository;
    private final DriverRepository driverRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;
    private final InspectionService inspectionService;
    private final MaintenanceService maintenanceService;
    private final EntityManager entityManager;
    private final InspectionRepository inspectionRepository;
    private final MaintenanceRepository maintenanceRepository;
    private final ReferenceValues referenceValues;
    private final PreventiveMaintenanceService preventiveMaintenanceService;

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
                "La date de fin doit être postérieure à la date de début.", 400);
        }

        List<Mission> vehicleOverlaps =
            missionRepository.findVehicleOverlaps(vehicleId, start, end, excludedMissionId);
        if (!vehicleOverlaps.isEmpty()) {
            String label = vehicleRepository.findById(vehicleId)
                .map(Vehicle::getCode).orElse(vehicleId);
            throw new ConflictException(
                "VEHICLE_OVERBOOKED",
                "L'engin " + label + " est déjà réservé sur cette période.",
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
                "L'opérateur " + label + " est déjà affecté sur cette période.",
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
            // L'état du jour ne dit rien de la période demandée : un engin en
            // mission aujourd'hui peut être libre la semaine prochaine. Seuls
            // les engins immobilisés sont écartés, comme à la création.
            .filter(v -> !isImmobilized(v))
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

    /**
     * Disponibilité de chaque engin et de chaque opérateur sur une période,
     * avec la raison d'une indisponibilité et les missions qui la causent.
     *
     * L'assistant de création se fondait sur l'état du jour : un engin réservé
     * le mois prochain était grisé pour cette semaine, et un engin en mission
     * aujourd'hui l'était pour toute date future. La période fait foi, avec la
     * même règle de chevauchement que la création.
     */
    @Transactional(readOnly = true)
    public AvailabilityResponse availability(LocalDate from, LocalDate to) {
        if (from == null || to == null) {
            throw new BusinessException("INVALID_PERIOD", "Dates de début et de fin obligatoires.", 400);
        }
        if (to.isBefore(from)) {
            throw new BusinessException("INVALID_PERIOD",
                "La date de fin doit être postérieure à la date de début.", 400);
        }
        List<Mission> overlapping = missionRepository.findOverlapping(from.atStartOfDay(), to.atTime(23, 59, 59));
        Map<String, List<Mission>> byVehicle = overlapping.stream()
            .collect(Collectors.groupingBy(m -> m.getVehicle().getId()));
        Map<String, List<Mission>> byDriver = overlapping.stream()
            // Rentré, l'opérateur est libre : seul l'engin attend le contrôle.
            .filter(m -> m.getDriver() != null && m.getStatus() != MissionStatus.CONTROLE)
            .collect(Collectors.groupingBy(m -> m.getDriver().getId()));

        List<AvailabilityResponse.VehicleSlot> vehicles = vehicleRepository.findByArchivedAtIsNull().stream()
            .sorted(Comparator.comparing(Vehicle::getCode, Comparator.nullsLast(String::compareTo)))
            .map(v -> {
                List<Mission> busy = byVehicle.getOrDefault(v.getId(), List.of());
                String reason = v.getStatus() == VehicleStatus.MAINTENANCE ? "En maintenance"
                    : v.getStatus() == VehicleStatus.HORS_SERVICE ? "Hors service"
                    : busy.isEmpty() ? null : "Réservé sur la période";
                return AvailabilityResponse.VehicleSlot.builder()
                    .id(v.getId()).code(v.getCode()).type(v.getType()).status(v.getStatus().name())
                    .free(reason == null).reason(reason)
                    .conflicts(busy.stream().map(this::toConflictDetail).toList())
                    .build();
            })
            .toList();

        List<AvailabilityResponse.DriverSlot> drivers = driverRepository.findAll().stream()
            .sorted(Comparator.comparing(Driver::getName, Comparator.nullsLast(String::compareToIgnoreCase)))
            .map(d -> {
                List<Mission> busy = byDriver.getOrDefault(d.getId(), List.of());
                String reason = d.getStatus() == DriverStatus.INDISPONIBLE ? "Indisponible"
                    : busy.isEmpty() ? null : "Affecté sur la période";
                return AvailabilityResponse.DriverSlot.builder()
                    .id(d.getId()).name(d.getName()).status(d.getStatus().name())
                    .vehicleCategories(List.copyOf(DriverResponse.parseList(d.getVehicleCategories())))
                    .free(reason == null).reason(reason)
                    .conflicts(busy.stream().map(this::toConflictDetail).toList())
                    .build();
            })
            .toList();

        return AvailabilityResponse.builder()
            .start(from.toString()).end(to.toString())
            .vehicles(vehicles).drivers(drivers)
            .build();
    }

    /**
     * Pose un verrou d'écriture sur la ligne et relit son état.
     *
     * Deux réservations simultanées du même engin passaient toutes deux le
     * contrôle de chevauchement, chacune ignorant la mission encore non
     * validée de l'autre : huit créations simultanées donnaient une mission et
     * trois erreurs serveur, et seule l'unicité du code empêchait la double
     * réservation. Le verrou les fait passer l'une après l'autre, et la
     * seconde voit la mission de la première. Les verrous sont toujours pris
     * dans le même ordre (mission, engin, opérateur) pour ne pas s'interbloquer.
     */
    private <T> T lock(T entity) {
        // La relecture écraserait une modification pas encore écrite : on
        // l'écrit d'abord (sans effet en début de transaction, le cas normal).
        entityManager.flush();
        entityManager.refresh(entity, LockModeType.PESSIMISTIC_WRITE);
        return entity;
    }

    private static boolean isImmobilized(Vehicle v) {
        return v.getStatus() == VehicleStatus.MAINTENANCE || v.getStatus() == VehicleStatus.HORS_SERVICE;
    }

    /**
     * Un opérateur indisponible, ou non habilité pour ce type d'engin, n'est
     * pas affectable (CDC §5.2, catégories d'engins autorisées). L'assistant
     * le grisait, mais le serveur l'acceptait : un appel direct ou un écran
     * resté ouvert affectait n'importe qui à n'importe quel engin.
     */
    private void assertDriverCanTake(Driver driver, Vehicle vehicle) {
        if (driver.getStatus() == DriverStatus.INDISPONIBLE) {
            throw new BusinessException("DRIVER_UNAVAILABLE",
                "L'opérateur " + driver.getName() + " est déclaré indisponible.", 409);
        }
        String type = vehicle.getType();
        if (type == null || type.isBlank()) {
            return;
        }
        Set<String> categories = DriverResponse.parseList(driver.getVehicleCategories());
        boolean qualified = categories.stream().anyMatch(c -> c.trim().equalsIgnoreCase(type.trim()));
        if (!qualified) {
            throw new BusinessException("DRIVER_NOT_QUALIFIED",
                "L'opérateur " + driver.getName() + " n'est pas habilité pour les engins de type " + type
                    + (categories.isEmpty() ? " : aucune habilitation n'est renseignée sur sa fiche."
                        : " (habilité : " + String.join(", ", categories) + ")."), 409);
        }
    }

    /**
     * Statut d'un opérateur d'après ses autres missions ouvertes : en mission
     * s'il en conduit une, réservé s'il en a une à venir, sinon disponible.
     * Un opérateur déclaré indisponible le reste : ce statut vient du chef de
     * projet, pas des missions.
     */
    private void refreshDriverStatus(Driver d, String leavingMissionId) {
        if (d == null || d.getStatus() == DriverStatus.INDISPONIBLE) {
            return;
        }
        List<Mission> open = missionRepository.findByDriver_IdAndStatusInAndIdNot(
            d.getId(), List.of(MissionStatus.AFFECTEE, MissionStatus.EN_COURS), leavingMissionId);
        d.setStatus(open.stream().anyMatch(m -> m.getStatus() == MissionStatus.EN_COURS) ? DriverStatus.EN_MISSION
            : open.isEmpty() ? DriverStatus.DISPONIBLE : DriverStatus.RESERVE);
        driverRepository.save(d);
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

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Mission createMission(String vehicleId, String driverId,
                                 LocalDateTime startDate, LocalDateTime endDate,
                                 String site, String client, Long budget, String actorId) {
        Vehicle vehicle = lock(vehicleRepository.findById(vehicleId)
            .orElseThrow(() -> new BusinessException("VEHICLE_NOT_FOUND", "Engin non trouve", 404)));
        Driver driver = lock(driverRepository.findById(driverId)
            .orElseThrow(() -> new BusinessException("DRIVER_NOT_FOUND", "Conducteur non trouve", 404)));

        assertVehicleBookable(vehicle);
        assertDriverCanTake(driver, vehicle);
        assertNoOverlap(vehicleId, driverId, startDate, endDate, null);

        Mission mission = Mission.builder()
            .code(nextCode())
            .vehicle(vehicle)
            .driver(driver)
            .startDate(startDate)
            .endDate(endDate)
            .site(referenceValues.site(site, null))
            .client(referenceValues.client(client))
            .budget(budget == null ? 0L : budget)
            .status(MissionStatus.AFFECTEE)
            .build();

        Mission saved = missionRepository.save(mission);

        reserve(vehicle);
        reserve(driver);

        auditService.log(actorId, AuditEventType.MISSION_CREATED, "Mission", saved.getId(),
            "Mission " + saved.getCode() + " creee sur " + saved.getSite());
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

    /** Change l'opérateur d'une mission qui n'est pas encore partie. */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Mission assignDriver(String missionId, String driverId, String actorId) {
        return reassign(missionId, null, driverId, actorId);
    }

    /**
     * Change l'engin, l'opérateur, ou les deux, d'une mission pas encore partie.
     *
     * Les deux ensemble, parce qu'un engin d'un autre type exige souvent un
     * autre opérateur : deux changements successifs seraient refusés chacun à
     * son tour, faute d'habilitation.
     *
     * Appliquée à une mission en cours, la réaffectation la remettait à
     * « affectée » : un second départ devenait possible, avec un second
     * contrôle, et l'ancien opérateur restait marqué en mission.
     *
     * @param vehicleId nouvel engin, ou null pour garder l'actuel
     * @param driverId nouvel opérateur, ou null pour garder l'actuel
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Mission reassign(String missionId, String vehicleId, String driverId, String actorId) {
        Mission mission = lock(require(missionId));
        if (mission.getStatus() != MissionStatus.AFFECTEE) {
            throw new BusinessException("INVALID_STATE",
                "L'engin et l'opérateur ne changent plus une fois la mission partie : le départ, les relevés"
                    + " et le retour leur sont attribués (état actuel : " + mission.getStatus() + ").", 409);
        }
        Vehicle previousVehicle = mission.getVehicle();
        Driver previousDriver = mission.getDriver();
        Vehicle vehicle = isBlank(vehicleId) ? previousVehicle : vehicleRepository.findById(vehicleId)
            .orElseThrow(() -> new BusinessException("VEHICLE_NOT_FOUND", "Engin non trouve", 404));
        Driver driver = isBlank(driverId) ? previousDriver : driverRepository.findById(driverId)
            .orElseThrow(() -> new BusinessException("DRIVER_NOT_FOUND", "Conducteur non trouve", 404));
        boolean newVehicle = !vehicle.getId().equals(previousVehicle.getId());
        boolean newDriver = !driver.getId().equals(previousDriver.getId());
        if (!newVehicle && !newDriver) {
            return mission;
        }

        // Toujours dans le même ordre (engins par identifiant, puis opérateurs) :
        // deux réaffectations croisées s'attendent au lieu de s'interbloquer.
        (newVehicle ? Stream.of(previousVehicle, vehicle) : Stream.of(vehicle))
            .sorted(Comparator.comparing(Vehicle::getId)).forEach(this::lock);
        (newDriver ? Stream.of(previousDriver, driver) : Stream.of(driver))
            .sorted(Comparator.comparing(Driver::getId)).forEach(this::lock);

        if (newVehicle) {
            assertVehicleBookable(vehicle);
        }
        assertDriverCanTake(driver, vehicle);
        assertNoOverlap(vehicle.getId(), driver.getId(),
            mission.getStartDate(), mission.getEndDate(), missionId);

        mission.setVehicle(vehicle);
        mission.setDriver(driver);
        Mission saved = missionRepository.save(mission);

        List<String> changes = new ArrayList<>();
        if (newVehicle) {
            reserve(vehicle);
            releaseVehicle(previousVehicle, missionId);
            changes.add("Engin " + vehicle.getCode() + " à la place de " + previousVehicle.getCode());
        }
        if (newDriver) {
            reserve(driver);
            refreshDriverStatus(previousDriver, missionId);
            changes.add("Opérateur " + driver.getName() + " à la place de " + previousDriver.getName());
        }
        auditService.log(actorId, AuditEventType.MISSION_ASSIGNED, "Mission", missionId,
            String.join(" ; ", changes));
        return saved;
    }

    /**
     * Annule une mission qui n'est pas partie : l'engin et l'opérateur sont
     * libérés, la mission reste dans l'historique avec son motif.
     *
     * Partie, elle ne s'annule plus : l'engin est sur le terrain, ses compteurs
     * ont tourné, et c'est le retour qui doit être enregistré.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Mission cancelMission(String missionId, String reason, String actorId) {
        if (isBlank(reason)) {
            throw new BusinessException("REASON_REQUIRED", "Indiquez le motif de l'annulation.", 400);
        }
        Mission mission = lock(require(missionId));
        if (mission.getStatus() != MissionStatus.AFFECTEE) {
            throw new BusinessException("INVALID_STATE", mission.getStatus().isFinished()
                ? "Cette mission est déjà terminée (" + mission.getStatus() + ")."
                : "Une mission partie ne s'annule pas : enregistrez son retour (état actuel : "
                    + mission.getStatus() + ").", 409);
        }
        Vehicle vehicle = lock(mission.getVehicle());
        Driver driver = lock(mission.getDriver());

        mission.setStatus(MissionStatus.ANNULEE);
        mission.setCancelReason(reason.trim());
        Mission saved = missionRepository.save(mission);
        releaseVehicle(vehicle, missionId);
        refreshDriverStatus(driver, missionId);

        auditService.log(actorId, AuditEventType.MISSION_CANCELLED, "Mission", missionId,
            "Mission " + mission.getCode() + " annulée : " + reason.trim());
        return saved;
    }

    private void assertVehicleBookable(Vehicle vehicle) {
        if (vehicle.isArchived()) {
            throw new BusinessException("VEHICLE_ARCHIVED",
                "L'engin " + vehicle.getCode() + " est retire du parc et ne peut plus etre affecte", 409);
        }
        if (isImmobilized(vehicle)) {
            throw new BusinessException("VEHICLE_UNAVAILABLE",
                "L'engin " + vehicle.getCode() + " est indisponible (" + vehicle.getStatus() + ")", 409);
        }
    }

    /**
     * « Réservé » ne remplace que « disponible ». Une mission planifiée pour
     * plus tard faisait passer un engin en mission, ou en contrôle, à
     * « réservé » : il semblait rentré alors qu'il était sur le terrain.
     */
    private void reserve(Vehicle vehicle) {
        if (vehicle.getStatus() == VehicleStatus.DISPONIBLE) {
            vehicle.setStatus(VehicleStatus.RESERVE);
            vehicleRepository.save(vehicle);
        }
    }

    private void reserve(Driver driver) {
        if (driver.getStatus() == DriverStatus.DISPONIBLE) {
            driver.setStatus(DriverStatus.RESERVE);
            driverRepository.save(driver);
        }
    }

    /** L'engin quitte une mission à venir : disponible, sauf si une autre l'attend ou s'il est immobilisé. */
    private void releaseVehicle(Vehicle vehicle, String leavingMissionId) {
        if (vehicle.getStatus() == VehicleStatus.RESERVE && !missionRepository
                .existsByVehicle_IdAndStatusAndIdNot(vehicle.getId(), MissionStatus.AFFECTEE, leavingMissionId)) {
            vehicle.setStatus(VehicleStatus.DISPONIBLE);
            vehicleRepository.save(vehicle);
        }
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
        if (mission.getStatus().isFinished()) {
            throw new BusinessException("INVALID_STATE", "Cette mission est terminée.", 409);
        }
        if (!mission.getVehicle().getId().equals(vehicleId)) {
            throw new BusinessException("VEHICLE_MISMATCH",
                "L'engin contrôlé n'est pas celui de votre mission.", 400);
        }
    }

    /**
     * Un opérateur ne saisit un plein ou une dépense que sur sa mission, tant
     * que le chef de projet ne l'a pas clôturée : après, les comptes sont arrêtés.
     */
    @Transactional(readOnly = true)
    public void assertDriverCanCharge(String missionId, String userId) {
        if (isBlank(missionId)) {
            throw new BusinessException("MISSION_REQUIRED",
                "Votre saisie se rattache à votre mission.", 400);
        }
        assertAssignedToDriver(missionId, userId);
        if (require(missionId).getStatus().isFinished()) {
            throw new BusinessException("INVALID_STATE",
                "Cette mission est terminée : transmettez le reçu à votre chef de projet.", 409);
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
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public DepartureResult startMission(String id, MissionReadingRequest reading, String actorId) {
        // Verrouillée : un double appui sur « Confirmer le départ » envoie deux
        // demandes ; la seconde attend la première et trouve la mission partie.
        Mission mission = lock(require(id));
        if (mission.getStatus() != MissionStatus.AFFECTEE) {
            throw new BusinessException("INVALID_STATE",
                "Seule une mission affectée peut démarrer (état actuel : " + mission.getStatus() + ")", 409);
        }
        Vehicle v = lock(mission.getVehicle());
        Driver driver = lock(mission.getDriver());
        if (isImmobilized(v)) {
            throw new BusinessException("VEHICLE_UNAVAILABLE",
                "L'engin " + v.getCode() + " est immobilisé (" + v.getStatus()
                    + ") : le départ n'est pas possible. Prévenez votre chef de projet.", 409);
        }
        assertFreeToLeave(mission, v, driver);
        LocalDateTime today = LocalDate.now().atStartOfDay();
        LocalDateTime planned = mission.getStartDate();
        boolean early = planned != null && planned.toLocalDate().isAfter(today.toLocalDate());
        if (early) {
            // Départ anticipé : la mission occupera l'engin et l'opérateur dès
            // aujourd'hui. Ces jours-là doivent être libres, sinon le départ
            // empiéterait sur une autre réservation sans que le planning le montre.
            assertNoOverlap(v.getId(), driver.getId(), today, mission.getEndDate(), mission.getId());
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
        if (early) {
            mission.setStartDate(today);
        }
        mission.setDepartureKm(reading.getKm());
        mission.setDepartureEngineHours(reading.getEngineHours());
        mission.setDepartureFuel(reading.getFuel());

        v.setStatus(VehicleStatus.EN_MISSION);
        v.setCurrentKm(reading.getKm());
        v.setEngineHours(reading.getEngineHours());
        v.setFuelLevel(reading.getFuel());
        vehicleRepository.save(v);

        driver.setStatus(DriverStatus.EN_MISSION);
        driverRepository.save(driver);

        auditService.log(actorId, AuditEventType.MISSION_STARTED, "Mission", id,
            "Depart enregistre (" + reading.getKm() + " km, controle " + check.getResult() + ")"
                + (early ? ", départ anticipé : prévu le " + planned.format(DAY) : ""));
        return new DepartureResult(missionRepository.save(mission), check, false, null);
    }

    /**
     * Un engin ne part pas tant qu'il est encore sur une autre mission (en
     * cours, ou rentré mais pas encore validé) ; un opérateur ne conduit pas
     * deux engins à la fois. Sans ce contrôle, deux missions du même engin
     * pouvaient être en cours ensemble, par exemple quand la précédente
     * déborde de sa période ou qu'une suivante part en avance.
     */
    private void assertFreeToLeave(Mission mission, Vehicle v, Driver d) {
        missionRepository.findByVehicle_IdAndStatusInAndIdNot(
                v.getId(), List.of(MissionStatus.EN_COURS, MissionStatus.CONTROLE), mission.getId())
            .stream().findFirst()
            .ifPresent(other -> {
                throw new BusinessException("VEHICLE_BUSY", other.getStatus() == MissionStatus.EN_COURS
                    ? "L'engin " + v.getCode() + " est encore sur la mission " + other.getCode()
                        + " : son retour doit être enregistré avant ce départ."
                    : "L'engin " + v.getCode() + " attend la validation du retour de la mission "
                        + other.getCode() + " par le chef de projet.", 409);
            });
        missionRepository.findByDriver_IdAndStatusInAndIdNot(
                d.getId(), List.of(MissionStatus.EN_COURS), mission.getId())
            .stream().findFirst()
            .ifPresent(other -> {
                throw new BusinessException("DRIVER_BUSY",
                    "Vous êtes encore sur la mission " + other.getCode() + " (" + other.getVehicle().getCode()
                        + ") : enregistrez d'abord son retour.", 409);
            });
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
        // L'engin attend la validation du chef de projet ; l'opérateur, lui,
        // a rendu l'engin et peut partir sur sa mission suivante.
        refreshDriverStatus(mission.getDriver(), id);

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
        // Un entretien programmé pas encore commencé n'immobilise pas l'engin.
        boolean inWorkshop = maintenanceRepository
            .findByVehicle_IdAndStatusIn(v.getId(), List.of(MaintenanceStatus.PLANIFIEE, MaintenanceStatus.EN_COURS))
            .stream().anyMatch(Maintenance::isOngoing);
        if (conform && inWorkshop) {
            throw new BusinessException("VEHICLE_IN_WORKSHOP",
                "L'engin " + v.getCode() + " a une intervention ouverte (contrôle bloquant) : il ne peut pas"
                    + " être remis en service. Envoyez-le en maintenance.", 409);
        }

        mission.setStatus(MissionStatus.CLOTUREE);
        if (conform) {
            // Remis en service, mais encore réservé si une mission l'attend.
            v.setStatus(missionRepository.existsByVehicle_IdAndStatus(v.getId(), MissionStatus.AFFECTEE)
                ? VehicleStatus.RESERVE : VehicleStatus.DISPONIBLE);
            vehicleRepository.save(v);
        } else if (!inWorkshop) {
            // Passe l'engin de CONTROLE à MAINTENANCE.
            maintenanceService.schedule(v.getId(), MaintenanceType.CORRECTIVE,
                describeReturnFault(mission, reason), null, null,
                userRepository.findById(actorId).orElse(null));
        }

        // Les compteurs du retour sont définitifs : c'est le moment d'ouvrir les entretiens échus.
        preventiveMaintenanceService.openDue(v, actorId);
        refreshDriverStatus(mission.getDriver(), id);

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
            null, Labels.clean(reading.getAnomaly()), reading.getKm(), null, actorId);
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
        List<String> faults = new ArrayList<>();
        if (!Boolean.TRUE.equals(i.getTyresOk())) faults.add("pneus");
        if (!Boolean.TRUE.equals(i.getBrakesOk())) faults.add("freins");
        if (!Boolean.TRUE.equals(i.getLightsOk())) faults.add("éclairage");
        if (!Boolean.TRUE.equals(i.getBodyworkOk())) faults.add("carrosserie");
        return faults.isEmpty() ? "jugé bloquant" : String.join(", ", faults) + " en défaut";
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
