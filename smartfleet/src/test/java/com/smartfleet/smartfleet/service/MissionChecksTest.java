package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.dto.MissionReadingRequest;
import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Contrôles de départ et de retour (CDC §5.4), sur la vraie base (H2).
 *
 * Avant ce module, la checklist saisie par le conducteur n'atteignait jamais
 * le serveur, et un retour « non conforme » laissait l'engin en maintenance
 * sans intervention à clôturer : il ne pouvait plus être remis en service.
 */
@SpringBootTest
@Transactional
class MissionChecksTest {

    @Autowired MissionService missionService;
    @Autowired MaintenanceService maintenanceService;
    @Autowired MissionRepository missionRepository;
    @Autowired VehicleRepository vehicleRepository;
    @Autowired DriverRepository driverRepository;
    @Autowired UserRepository userRepository;
    @Autowired InspectionRepository inspectionRepository;
    @Autowired MaintenanceRepository maintenanceRepository;

    private Vehicle vehicle;
    private User driverUser;
    private Mission mission;

    @BeforeEach
    void setUp() {
        String tag = UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        vehicle = vehicleRepository.save(Vehicle.builder()
            .code("CTL-" + tag).type("Pelle").licensePlate("CI-CTL-" + tag)
            .status(VehicleStatus.DISPONIBLE)
            .initialKm(1000).currentKm(1000).engineHours(500).fuelLevel(80).build());
        driverUser = userRepository.save(User.builder()
            .email("ctl-" + tag + "@test.ci").password("unused").name("Awa Konan")
            .role(UserRole.CONDUCTEUR).enabled(true).build());
        Driver driver = driverRepository.save(Driver.builder()
            .name("Awa Konan").email(driverUser.getEmail()).phone("+2250700000099")
            .status(DriverStatus.DISPONIBLE).user(driverUser)
            .skills("[\"Pelle\"]").licenseType("C").vehicleCategories("[\"Pelle\"]").build());
        mission = missionService.createMission(vehicle.getId(), driver.getId(),
            LocalDateTime.of(2027, 3, 1, 8, 0), LocalDateTime.of(2027, 3, 5, 18, 0),
            "Chantier test", "Client test", 1_000_000L, "tester");
    }

    private static MissionReadingRequest reading(int km, int hours, int fuel,
                                                 boolean tyres, boolean brakes, boolean lights, boolean body,
                                                 String anomaly) {
        return new MissionReadingRequest(km, hours, fuel,
            new MissionReadingRequest.Checklist(tyres, brakes, lights, body), anomaly);
    }

    private static MissionReadingRequest ok(int km, int hours, int fuel) {
        return reading(km, hours, fuel, true, true, true, true, null);
    }

    private List<Inspection> checks() {
        return inspectionRepository.findByMission_IdOrderByCreatedAtDesc(mission.getId());
    }

    private List<Maintenance> openInterventions() {
        return maintenanceRepository.findByVehicle_IdAndStatusIn(vehicle.getId(),
            List.of(MaintenanceStatus.PLANIFIEE, MaintenanceStatus.EN_COURS));
    }

    private static String codeOf(Throwable t) {
        return ((BusinessException) t).getCode();
    }

    @Nested
    @DisplayName("Départ")
    class Depart {

        @Test
        @DisplayName("enregistre le contrôle avant départ, ses quatre points et son auteur")
        void controleEnregistre() {
            var result = missionService.startMission(mission.getId(), ok(1010, 502, 75), driverUser.getId());

            assertThat(result.blocked()).isFalse();
            assertThat(result.mission().getStatus()).isEqualTo(MissionStatus.EN_COURS);
            assertThat(checks()).singleElement().satisfies(i -> {
                assertThat(i.getType()).isEqualTo(InspectionType.AVANT_DEPART);
                assertThat(i.getResult()).isEqualTo(InspectionResult.OK);
                assertThat(i.getKmReading()).isEqualTo(1010);
                assertThat(i.getInspector()).isNotNull();
                assertThat(i.getInspector().getName()).isEqualTo("Awa Konan");
            });
        }

        @Test
        @DisplayName("des freins en défaut bloquent le départ et immobilisent l'engin")
        void freinsBloquent() {
            var result = missionService.startMission(mission.getId(),
                reading(1010, 502, 75, true, false, true, true, "Pédale molle"), driverUser.getId());

            assertThat(result.blocked()).isTrue();
            assertThat(result.reason()).contains("freins").contains(vehicle.getCode());
            assertThat(missionRepository.findById(mission.getId()).orElseThrow().getStatus())
                .isEqualTo(MissionStatus.AFFECTEE);
            assertThat(vehicleRepository.findById(vehicle.getId()).orElseThrow().getStatus())
                .isEqualTo(VehicleStatus.MAINTENANCE);
            assertThat(openInterventions()).hasSize(1);
            assertThat(checks()).singleElement()
                .satisfies(i -> assertThat(i.getResult()).isEqualTo(InspectionResult.CRITIQUE));
        }

        @Test
        @DisplayName("un défaut mineur est consigné sans empêcher le départ")
        void defautMineur() {
            var result = missionService.startMission(mission.getId(),
                reading(1010, 502, 75, true, true, false, true, "Feu arrière gauche HS"), driverUser.getId());

            assertThat(result.blocked()).isFalse();
            assertThat(result.mission().getStatus()).isEqualTo(MissionStatus.EN_COURS);
            assertThat(checks()).singleElement().satisfies(i -> {
                assertThat(i.getResult()).isEqualTo(InspectionResult.ATTENTION);
                assertThat(i.getAnomaly()).isEqualTo("Feu arrière gauche HS");
            });
        }

        @Test
        @DisplayName("un point en défaut sans description est refusé")
        void descriptionExigee() {
            assertThatThrownBy(() -> missionService.startMission(mission.getId(),
                    reading(1010, 502, 75, false, true, true, true, "  "), driverUser.getId()))
                .satisfies(e -> assertThat(codeOf(e)).isEqualTo("ANOMALY_REQUIRED"));
            assertThat(checks()).isEmpty();
        }

        @Test
        @DisplayName("un compteur inférieur au dernier relevé de l'engin est refusé")
        void compteurQuiRecule() {
            assertThatThrownBy(() -> missionService.startMission(mission.getId(), ok(900, 502, 75),
                    driverUser.getId()))
                .satisfies(e -> assertThat(codeOf(e)).isEqualTo("INVALID_COUNTER"))
                .hasMessageContaining("1000");
            assertThatThrownBy(() -> missionService.startMission(mission.getId(), ok(1010, 400, 75),
                    driverUser.getId()))
                .satisfies(e -> assertThat(codeOf(e)).isEqualTo("INVALID_COUNTER"));
        }

        @Test
        @DisplayName("un engin passé à l'atelier entre-temps ne part pas")
        void enginImmobilise() {
            vehicle.setStatus(VehicleStatus.MAINTENANCE);
            vehicleRepository.save(vehicle);

            assertThatThrownBy(() -> missionService.startMission(mission.getId(), ok(1010, 502, 75),
                    driverUser.getId()))
                .satisfies(e -> assertThat(codeOf(e)).isEqualTo("VEHICLE_UNAVAILABLE"));
        }
    }

    @Nested
    @DisplayName("Retour")
    class Retour {

        @BeforeEach
        void depart() {
            missionService.startMission(mission.getId(), ok(1010, 502, 75), driverUser.getId());
        }

        @Test
        @DisplayName("enregistre le contrôle de retour et passe la mission en contrôle")
        void controleRetour() {
            Mission m = missionService.endMission(mission.getId(),
                reading(1137, 509, 31, true, true, true, false, "Rétroviseur cassé"), driverUser.getId());

            assertThat(m.getStatus()).isEqualTo(MissionStatus.CONTROLE);
            assertThat(m.getArrivalKm()).isEqualTo(1137);
            assertThat(checks()).filteredOn(i -> i.getType() == InspectionType.APRES_MISSION)
                .singleElement().satisfies(i -> {
                    assertThat(i.getResult()).isEqualTo(InspectionResult.ATTENTION);
                    assertThat(i.getBodyworkOk()).isFalse();
                });
            assertThat(vehicleRepository.findById(vehicle.getId()).orElseThrow().getStatus())
                .isEqualTo(VehicleStatus.CONTROLE);
        }

        @Test
        @DisplayName("des heures moteur inférieures au départ sont refusées")
        void heuresQuiReculent() {
            assertThatThrownBy(() -> missionService.endMission(mission.getId(), ok(1137, 501, 31),
                    driverUser.getId()))
                .satisfies(e -> assertThat(codeOf(e)).isEqualTo("INVALID_COUNTER"))
                .hasMessageContaining("502");
        }

        @Test
        @DisplayName("un retour bloquant immobilise l'engin et interdit de le valider conforme")
        void retourBloquant() {
            missionService.endMission(mission.getId(),
                reading(1137, 509, 31, true, false, true, true, "Freins qui grincent"), driverUser.getId());

            assertThat(vehicleRepository.findById(vehicle.getId()).orElseThrow().getStatus())
                .isEqualTo(VehicleStatus.MAINTENANCE);
            assertThat(openInterventions()).hasSize(1);

            assertThatThrownBy(() -> missionService.validateReturn(mission.getId(), true, "manager"))
                .satisfies(e -> assertThat(codeOf(e)).isEqualTo("VEHICLE_IN_WORKSHOP"));

            Mission closed = missionService.validateReturn(mission.getId(), false, null, "manager");
            assertThat(closed.getStatus()).isEqualTo(MissionStatus.CLOTUREE);
            // L'intervention ouverte par le contrôle suffit : pas de doublon.
            assertThat(openInterventions()).hasSize(1);
        }
    }

    @Nested
    @DisplayName("Validation du retour")
    class Validation {

        @BeforeEach
        void departEtRetour() {
            missionService.startMission(mission.getId(), ok(1010, 502, 75), driverUser.getId());
            missionService.endMission(mission.getId(), ok(1137, 509, 31), driverUser.getId());
        }

        @Test
        @DisplayName("conforme : la mission est close, l'engin et le conducteur redeviennent disponibles")
        void conforme() {
            Mission m = missionService.validateReturn(mission.getId(), true, null, "manager");

            assertThat(m.getStatus()).isEqualTo(MissionStatus.CLOTUREE);
            assertThat(vehicleRepository.findById(vehicle.getId()).orElseThrow().getStatus())
                .isEqualTo(VehicleStatus.DISPONIBLE);
            assertThat(m.getDriver().getStatus()).isEqualTo(DriverStatus.DISPONIBLE);
            assertThat(openInterventions()).isEmpty();
        }

        @Test
        @DisplayName("non conforme : une intervention est ouverte, et la clôturer remet l'engin en service")
        void nonConforme() {
            missionService.validateReturn(mission.getId(), false, "Fuite hydraulique au bras", "manager");

            assertThat(vehicleRepository.findById(vehicle.getId()).orElseThrow().getStatus())
                .isEqualTo(VehicleStatus.MAINTENANCE);
            List<Maintenance> open = openInterventions();
            assertThat(open).singleElement().satisfies(mt -> {
                assertThat(mt.getType()).isEqualTo(MaintenanceType.CORRECTIVE);
                assertThat(mt.getDescription())
                    .contains(mission.getCode())
                    .contains("Fuite hydraulique au bras");
            });

            // Avant correction, l'engin restait en maintenance faute
            // d'intervention à clôturer.
            maintenanceService.complete(open.get(0).getId(), 150_000, "Atelier central", null, null, false);
            assertThat(vehicleRepository.findById(vehicle.getId()).orElseThrow().getStatus())
                .isEqualTo(VehicleStatus.DISPONIBLE);
        }
    }
}
