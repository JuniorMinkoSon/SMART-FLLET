package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.exception.ConflictException;
import com.smartfleet.smartfleet.repository.DriverRepository;
import com.smartfleet.smartfleet.repository.MissionRepository;
import com.smartfleet.smartfleet.repository.VehicleRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import com.smartfleet.smartfleet.dto.AvailabilityResponse;
import com.smartfleet.smartfleet.dto.MissionReadingRequest;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.assertThatCode;

/**
 * ANTI-OVERBOOKING — tests d'integration sur la vraie base (H2).
 * Le scenario de reference de la specification est le premier test.
 */
@SpringBootTest
@Transactional
class MissionOverbookingTest {

    @Autowired MissionService missionService;
    @Autowired MissionRepository missionRepository;
    @Autowired VehicleRepository vehicleRepository;
    @Autowired DriverRepository driverRepository;

    private Vehicle enginX;
    private Vehicle enginY;
    private Driver driverA;
    private Driver driverB;

    @BeforeEach
    void setUp() {
        missionRepository.deleteAll();

        enginX = vehicleRepository.save(Vehicle.builder()
            .code("TEST-X").type("Pelle").licensePlate("CI-TEST-X")
            .status(VehicleStatus.DISPONIBLE)
            .initialKm(0).currentKm(0).engineHours(0).fuelLevel(100).build());

        enginY = vehicleRepository.save(Vehicle.builder()
            .code("TEST-Y").type("Pelle").licensePlate("CI-TEST-Y")
            .status(VehicleStatus.DISPONIBLE)
            .initialKm(0).currentKm(0).engineHours(0).fuelLevel(100).build());

        driverA = driverRepository.save(Driver.builder()
            .name("Conducteur A").email("a-" + System.nanoTime() + "@test.ci")
            .phone("+2250700000001").status(DriverStatus.DISPONIBLE)
            .skills("[\"Pelle\"]").licenseType("C").vehicleCategories("[\"Pelle\"]").build());

        driverB = driverRepository.save(Driver.builder()
            .name("Conducteur B").email("b-" + System.nanoTime() + "@test.ci")
            .phone("+2250700000002").status(DriverStatus.DISPONIBLE)
            .skills("[\"Pelle\"]").licenseType("C").vehicleCategories("[\"Pelle\"]").build());
    }

    /** Relevé avec une checklist entièrement conforme. */
    private static MissionReadingRequest reading(int km, int hours, int fuel) {
        return new MissionReadingRequest(km, hours, fuel,
            new MissionReadingRequest.Checklist(true, true, true, true), null);
    }

    private LocalDateTime d(int day) {
        return LocalDateTime.of(2026, 9, day, 8, 0);
    }

    @Test
    @DisplayName("Scenario specification : Engin X 01->10 puis 05->15 doit etre refuse")
    void rejectsOverlappingAssignmentOnSameVehicle() {
        missionService.createMission(enginX.getId(), driverA.getId(),
            d(1), d(10), "Projet A", "Client A", 1_000_000L, "tester");

        assertThatThrownBy(() -> missionService.createMission(
                enginX.getId(), driverB.getId(),
                d(5), d(15), "Projet B", "Client B", 2_000_000L, "tester"))
            .isInstanceOf(ConflictException.class)
            .hasMessageContaining("TEST-X");

        assertThat(missionRepository.findAll()).hasSize(1);
    }

    @Test
    @DisplayName("Le conflit expose les missions fautives et des engins alternatifs")
    void conflictCarriesDetailsAndAlternatives() {
        missionService.createMission(enginX.getId(), driverA.getId(),
            d(1), d(10), "Projet A", "Client A", 1_000_000L, "tester");

        try {
            missionService.createMission(enginX.getId(), driverB.getId(),
                d(5), d(15), "Projet B", "Client B", 1L, "tester");
            org.junit.jupiter.api.Assertions.fail("un ConflictException etait attendu");
        } catch (ConflictException ex) {
            assertThat(ex.getCode()).isEqualTo("VEHICLE_OVERBOOKED");
            assertThat(ex.getConflicts()).hasSize(1);
            assertThat(ex.getConflicts().get(0).site()).isEqualTo("Projet A");
            // TEST-Y est du meme type, disponible et libre sur la periode.
            assertThat(ex.getAlternatives())
                .extracting(ConflictException.AlternativeVehicle::code)
                .contains("TEST-Y");
        }
    }

    @Test
    @DisplayName("Un meme conducteur ne peut pas etre sur deux missions qui se chevauchent")
    void rejectsOverlappingAssignmentOnSameDriver() {
        missionService.createMission(enginX.getId(), driverA.getId(),
            d(1), d(10), "Projet A", "Client A", 1L, "tester");

        assertThatThrownBy(() -> missionService.createMission(
                enginY.getId(), driverA.getId(),
                d(8), d(12), "Projet B", "Client B", 1L, "tester"))
            .isInstanceOf(ConflictException.class)
            .hasMessageContaining("Conducteur A");
    }

    @Test
    @DisplayName("Des periodes disjointes sont acceptees")
    void acceptsNonOverlappingPeriods() {
        missionService.createMission(enginX.getId(), driverA.getId(),
            d(1), d(10), "Projet A", "Client A", 1L, "tester");

        assertThatCode(() -> missionService.createMission(
                enginX.getId(), driverA.getId(),
                d(11), d(20), "Projet B", "Client B", 1L, "tester"))
            .doesNotThrowAnyException();

        assertThat(missionRepository.findAll()).hasSize(2);
    }

    @Test
    @DisplayName("Le chevauchement d'un seul jour suffit a declencher le conflit")
    void rejectsSingleDayOverlap() {
        missionService.createMission(enginX.getId(), driverA.getId(),
            d(1), d(10), "Projet A", "Client A", 1L, "tester");

        assertThatThrownBy(() -> missionService.createMission(
                enginX.getId(), driverB.getId(),
                d(10), d(20), "Projet B", "Client B", 1L, "tester"))
            .isInstanceOf(ConflictException.class);
    }

    @Test
    @DisplayName("Une mission cloturee libere l'engin pour la meme periode")
    void closedMissionFreesTheVehicle() {
        Mission first = missionService.createMission(enginX.getId(), driverA.getId(),
            d(1), d(10), "Projet A", "Client A", 1L, "tester");

        missionService.startMission(first.getId(), reading(100, 10, 90), "tester");
        missionService.endMission(first.getId(), reading(200, 20, 40), "tester");
        missionService.validateReturn(first.getId(), true, "tester");

        assertThatCode(() -> missionService.createMission(
                enginX.getId(), driverA.getId(),
                d(5), d(15), "Projet B", "Client B", 1L, "tester"))
            .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Un engin en maintenance ne peut pas etre affecte")
    void rejectsVehicleUnderMaintenance() {
        enginX.setStatus(VehicleStatus.MAINTENANCE);
        vehicleRepository.save(enginX);

        assertThatThrownBy(() -> missionService.createMission(
                enginX.getId(), driverA.getId(),
                d(1), d(10), "Projet A", "Client A", 1L, "tester"))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("indisponible");
    }

    @Test
    @DisplayName("Une date de fin anterieure au debut est refusee")
    void rejectsInvertedPeriod() {
        assertThatThrownBy(() -> missionService.createMission(
                enginX.getId(), driverA.getId(),
                d(10), d(1), "Projet A", "Client A", 1L, "tester"))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("postérieure");
    }

    @Test
    @DisplayName("getAvailableVehicles exclut les engins occupes sur la periode")
    void availabilityExcludesBusyVehicles() {
        missionService.createMission(enginX.getId(), driverA.getId(),
            d(1), d(10), "Projet A", "Client A", 1L, "tester");

        List<Vehicle> available = missionService.getAvailableVehicles(d(5), d(8));
        assertThat(available).extracting(Vehicle::getCode).doesNotContain("TEST-X");
        assertThat(available).extracting(Vehicle::getCode).contains("TEST-Y");
    }

    @Test
    @DisplayName("La reaffectation d'une mission ne se bloque pas elle-meme")
    void reassignmentIgnoresTheMissionItself() {
        Mission m = missionService.createMission(enginX.getId(), driverA.getId(),
            d(1), d(10), "Projet A", "Client A", 1L, "tester");

        assertThatCode(() -> missionService.assignDriver(m.getId(), driverB.getId(), "tester"))
            .doesNotThrowAnyException();
    }

    // ------------------------------------------------------------------
    // Habilitations, statuts, réaffectation et départs
    // ------------------------------------------------------------------

    private static LocalDateTime inDays(int days) {
        return LocalDate.now().plusDays(days).atStartOfDay();
    }

    private Driver driver(String name, String categories, DriverStatus status) {
        return driverRepository.save(Driver.builder()
            .name(name).email("op-" + System.nanoTime() + "@test.ci")
            .phone("+2250700000009").status(status)
            .skills(categories).licenseType("C").vehicleCategories(categories).build());
    }

    private Mission book(Vehicle v, Driver d, LocalDateTime start, LocalDateTime end) {
        return missionService.createMission(v.getId(), d.getId(), start, end, "Projet", "Client", 1L, "tester");
    }

    private VehicleStatus statusOf(Vehicle v) {
        return vehicleRepository.findById(v.getId()).orElseThrow().getStatus();
    }

    private DriverStatus statusOf(Driver d) {
        return driverRepository.findById(d.getId()).orElseThrow().getStatus();
    }

    @Test
    @DisplayName("Un opérateur non habilité pour le type d'engin est refusé, la casse est tolérée")
    void rejectsUnqualifiedDriver() {
        Driver camion = driver("Opérateur Camion", "[\"Camion\"]", DriverStatus.DISPONIBLE);
        assertThatThrownBy(() -> book(enginX, camion, d(1), d(2)))
            .isInstanceOf(BusinessException.class)
            .hasFieldOrPropertyWithValue("code", "DRIVER_NOT_QUALIFIED")
            .hasMessageContaining("Pelle")
            .hasMessageContaining("Camion");

        Driver none = driver("Sans Habilitation", null, DriverStatus.DISPONIBLE);
        assertThatThrownBy(() -> book(enginX, none, d(1), d(2)))
            .hasFieldOrPropertyWithValue("code", "DRIVER_NOT_QUALIFIED")
            .hasMessageContaining("aucune habilitation");

        Driver lower = driver("Opérateur pelle", "[\"pelle\"]", DriverStatus.DISPONIBLE);
        assertThatCode(() -> book(enginX, lower, d(1), d(2))).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Un opérateur déclaré indisponible n'est pas affectable")
    void rejectsUnavailableDriver() {
        Driver off = driver("Opérateur Absent", "[\"Pelle\"]", DriverStatus.INDISPONIBLE);
        assertThatThrownBy(() -> book(enginX, off, d(1), d(2)))
            .hasFieldOrPropertyWithValue("code", "DRIVER_UNAVAILABLE");
    }

    @Test
    @DisplayName("Une réservation future ne fait pas passer un engin en mission à « réservé »")
    void futureBookingKeepsOngoingStatus() {
        Mission now = book(enginX, driverA, d(1), d(2));
        missionService.startMission(now.getId(), reading(100, 10, 90), "tester");

        book(enginX, driverB, d(20), d(22));
        assertThat(statusOf(enginX)).isEqualTo(VehicleStatus.EN_MISSION);
        assertThat(statusOf(driverA)).isEqualTo(DriverStatus.EN_MISSION);

        book(enginY, driverA, d(25), d(26));
        assertThat(statusOf(driverA)).isEqualTo(DriverStatus.EN_MISSION);
    }

    @Test
    @DisplayName("Une mission partie ne change plus d'opérateur et reste en cours")
    void startedMissionCannotBeReassigned() {
        Mission m = book(enginX, driverA, d(1), d(3));
        missionService.startMission(m.getId(), reading(100, 10, 90), "tester");

        assertThatThrownBy(() -> missionService.assignDriver(m.getId(), driverB.getId(), "tester"))
            .hasFieldOrPropertyWithValue("code", "INVALID_STATE");
        assertThat(missionRepository.findById(m.getId()).orElseThrow().getStatus())
            .isEqualTo(MissionStatus.EN_COURS);
    }

    @Test
    @DisplayName("La réaffectation libère l'ancien opérateur et vérifie l'habilitation du nouveau")
    void reassignmentReleasesPreviousDriver() {
        Mission m = book(enginX, driverA, d(1), d(3));
        missionService.assignDriver(m.getId(), driverB.getId(), "tester");

        assertThat(statusOf(driverA)).isEqualTo(DriverStatus.DISPONIBLE);
        assertThat(statusOf(driverB)).isEqualTo(DriverStatus.RESERVE);
        assertThat(missionRepository.findById(m.getId()).orElseThrow().getStatus())
            .isEqualTo(MissionStatus.AFFECTEE);

        Driver camion = driver("Opérateur Camion", "[\"Camion\"]", DriverStatus.DISPONIBLE);
        assertThatThrownBy(() -> missionService.assignDriver(m.getId(), camion.getId(), "tester"))
            .hasFieldOrPropertyWithValue("code", "DRIVER_NOT_QUALIFIED");
    }

    @Test
    @DisplayName("Un engin encore en mission, ou en attente de validation, ne repart pas")
    void vehicleCannotLeaveTwice() {
        Mission first = book(enginX, driverA, d(1), d(2));
        Mission second = book(enginX, driverB, d(5), d(6));
        missionService.startMission(first.getId(), reading(100, 10, 90), "tester");

        assertThatThrownBy(() -> missionService.startMission(second.getId(), reading(150, 15, 90), "tester"))
            .hasFieldOrPropertyWithValue("code", "VEHICLE_BUSY")
            .hasMessageContaining(first.getCode());

        missionService.endMission(first.getId(), reading(200, 20, 40), "tester");
        assertThatThrownBy(() -> missionService.startMission(second.getId(), reading(250, 25, 80), "tester"))
            .hasFieldOrPropertyWithValue("code", "VEHICLE_BUSY")
            .hasMessageContaining("validation");

        missionService.validateReturn(first.getId(), true, "tester");
        assertThatCode(() -> missionService.startMission(second.getId(), reading(250, 25, 80), "tester"))
            .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Un opérateur ne conduit pas deux engins à la fois")
    void driverCannotLeaveTwice() {
        Mission onX = book(enginX, driverA, d(1), d(2));
        Mission onY = book(enginY, driverA, d(5), d(6));
        missionService.startMission(onX.getId(), reading(100, 10, 90), "tester");

        assertThatThrownBy(() -> missionService.startMission(onY.getId(), reading(10, 1, 90), "tester"))
            .hasFieldOrPropertyWithValue("code", "DRIVER_BUSY")
            .hasMessageContaining(onX.getCode());
    }

    @Test
    @DisplayName("Au retour l'opérateur est libéré ; validé, l'engin reste réservé si une mission l'attend")
    void releaseAfterReturn() {
        Mission first = book(enginX, driverA, d(1), d(2));
        book(enginX, driverB, d(20), d(22));
        missionService.startMission(first.getId(), reading(100, 10, 90), "tester");
        missionService.endMission(first.getId(), reading(200, 20, 40), "tester");

        assertThat(statusOf(driverA)).isEqualTo(DriverStatus.DISPONIBLE);
        assertThat(statusOf(enginX)).isEqualTo(VehicleStatus.CONTROLE);

        missionService.validateReturn(first.getId(), true, "tester");
        assertThat(statusOf(enginX)).isEqualTo(VehicleStatus.RESERVE);
    }

    @Test
    @DisplayName("Un départ anticipé avance la mission à aujourd'hui si l'engin et l'opérateur sont libres")
    void earlyDepartureMovesTheStart() {
        Mission m = book(enginY, driverA, inDays(5), inDays(7));
        missionService.startMission(m.getId(), reading(10, 1, 90), "tester");

        Mission started = missionRepository.findById(m.getId()).orElseThrow();
        assertThat(started.getStatus()).isEqualTo(MissionStatus.EN_COURS);
        assertThat(started.getStartDate()).isEqualTo(LocalDate.now().atStartOfDay());
    }

    @Test
    @DisplayName("Un départ anticipé est refusé s'il empiète sur une autre réservation")
    void earlyDepartureCannotOverlap() {
        Mission later = book(enginY, driverA, inDays(5), inDays(7));
        Mission between = book(enginY, driverB, inDays(2), inDays(3));

        try {
            missionService.startMission(later.getId(), reading(10, 1, 90), "tester");
            org.junit.jupiter.api.Assertions.fail("un ConflictException etait attendu");
        } catch (ConflictException ex) {
            assertThat(ex.getCode()).isEqualTo("VEHICLE_OVERBOOKED");
            assertThat(ex.getConflicts()).extracting(ConflictException.ConflictDetail::missionCode)
                .containsExactly(between.getCode());
        }
        Mission unchanged = missionRepository.findById(later.getId()).orElseThrow();
        assertThat(unchanged.getStatus()).isEqualTo(MissionStatus.AFFECTEE);
        assertThat(unchanged.getStartDate()).isEqualTo(inDays(5));
    }

    @Test
    @DisplayName("Les alternatives retiennent un engin réservé sur une autre période")
    void alternativesFollowThePeriod() {
        book(enginY, driverB, d(20), d(25));
        assertThat(statusOf(enginY)).isEqualTo(VehicleStatus.RESERVE);
        book(enginX, driverA, d(1), d(10));

        try {
            book(enginX, driverB, d(5), d(6));
            org.junit.jupiter.api.Assertions.fail("un ConflictException etait attendu");
        } catch (ConflictException ex) {
            assertThat(ex.getAlternatives()).extracting(ConflictException.AlternativeVehicle::code)
                .contains("TEST-Y");
        }
    }

    @Test
    @DisplayName("Disponibilités par période : raison et mission en cause pour chaque engin et opérateur")
    void availabilityExplainsEachResource() {
        Mission m = book(enginX, driverA, d(1), d(10));
        enginY.setStatus(VehicleStatus.MAINTENANCE);
        vehicleRepository.save(enginY);
        Driver off = driver("Opérateur Absent", "[\"Pelle\"]", DriverStatus.INDISPONIBLE);

        AvailabilityResponse during = missionService.availability(LocalDate.of(2026, 9, 5), LocalDate.of(2026, 9, 6));
        var x = during.getVehicles().stream().filter(v -> v.getId().equals(enginX.getId())).findFirst().orElseThrow();
        assertThat(x.isFree()).isFalse();
        assertThat(x.getReason()).isEqualTo("Réservé sur la période");
        assertThat(x.getConflicts()).extracting(ConflictException.ConflictDetail::missionCode)
            .containsExactly(m.getCode());
        var y = during.getVehicles().stream().filter(v -> v.getId().equals(enginY.getId())).findFirst().orElseThrow();
        assertThat(y.getReason()).isEqualTo("En maintenance");

        var a = during.getDrivers().stream().filter(d -> d.getId().equals(driverA.getId())).findFirst().orElseThrow();
        assertThat(a.getReason()).isEqualTo("Affecté sur la période");
        assertThat(a.getVehicleCategories()).containsExactly("Pelle");
        var b = during.getDrivers().stream().filter(d -> d.getId().equals(driverB.getId())).findFirst().orElseThrow();
        assertThat(b.isFree()).isTrue();
        var absent = during.getDrivers().stream().filter(d -> d.getId().equals(off.getId())).findFirst().orElseThrow();
        assertThat(absent.getReason()).isEqualTo("Indisponible");

        AvailabilityResponse after = missionService.availability(LocalDate.of(2026, 9, 11), LocalDate.of(2026, 9, 12));
        assertThat(after.getVehicles()).filteredOn(v -> v.getId().equals(enginX.getId()))
            .singleElement().extracting(AvailabilityResponse.VehicleSlot::isFree).isEqualTo(true);

        assertThatThrownBy(() -> missionService.availability(LocalDate.of(2026, 9, 6), LocalDate.of(2026, 9, 5)))
            .hasFieldOrPropertyWithValue("code", "INVALID_PERIOD");
    }

    @Test
    @DisplayName("Un opérateur rentré est libre pour le reste de la période ; l'engin attend sa validation")
    void returnedDriverIsFreeButNotTheVehicle() {
        Mission first = book(enginX, driverA, d(1), d(10));
        missionService.startMission(first.getId(), reading(100, 10, 90), "tester");
        missionService.endMission(first.getId(), reading(200, 20, 40), "tester");

        assertThatCode(() -> book(enginY, driverA, d(5), d(6))).doesNotThrowAnyException();
        assertThatThrownBy(() -> book(enginX, driverB, d(7), d(8)))
            .isInstanceOf(ConflictException.class)
            .hasFieldOrPropertyWithValue("code", "VEHICLE_OVERBOOKED");

        AvailabilityResponse av = missionService.availability(LocalDate.of(2026, 9, 7), LocalDate.of(2026, 9, 8));
        assertThat(av.getDrivers()).filteredOn(x -> x.getId().equals(driverA.getId()))
            .singleElement().extracting(AvailabilityResponse.DriverSlot::isFree).isEqualTo(true);
        assertThat(av.getVehicles()).filteredOn(x -> x.getId().equals(enginX.getId()))
            .singleElement().extracting(AvailabilityResponse.VehicleSlot::isFree).isEqualTo(false);
    }
}
