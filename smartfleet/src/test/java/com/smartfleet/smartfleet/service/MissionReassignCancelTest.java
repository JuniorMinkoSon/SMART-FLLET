package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.exception.ConflictException;
import com.smartfleet.smartfleet.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Annulation d'une mission et changement d'engin ou d'opérateur avant le départ (CDC §5.3). */
@SpringBootTest
@Transactional
class MissionReassignCancelTest {

    private static final LocalDateTime START = LocalDateTime.of(2027, 8, 2, 0, 0);
    private static final LocalDateTime END = LocalDateTime.of(2027, 8, 6, 23, 59, 59);

    @Autowired MissionService missions;
    @Autowired AuditService audit;
    @Autowired MissionRepository missionRepository;
    @Autowired VehicleRepository vehicleRepository;
    @Autowired DriverRepository driverRepository;
    @Autowired UserRepository userRepository;

    private Vehicle pelle;
    private Vehicle autrePelle;
    private Vehicle camion;
    private Driver awa;
    private Driver jean;
    private Mission mission;

    @BeforeEach
    void setUp() {
        pelle = vehicle("Pelle");
        autrePelle = vehicle("Pelle");
        camion = vehicle("Camion");
        awa = driver("Awa", "Pelle");
        jean = driver("Jean", "Camion");
        mission = create(pelle, awa, START, END);
    }

    private Vehicle vehicle(String type) {
        String tag = UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        return vehicleRepository.save(Vehicle.builder().code("REA-" + tag).type(type)
            .licensePlate("CI-" + tag).status(VehicleStatus.DISPONIBLE)
            .initialKm(0).currentKm(0).engineHours(0).fuelLevel(80).build());
    }

    private Driver driver(String name, String category) {
        return driverRepository.save(Driver.builder().name(name).email(UUID.randomUUID() + "@rea.test")
            .phone("+2250700000000").status(DriverStatus.DISPONIBLE).licenseType("C")
            .skills("[]").vehicleCategories("[\"" + category + "\"]").build());
    }

    private Mission create(Vehicle v, Driver d, LocalDateTime start, LocalDateTime end) {
        return missions.createMission(v.getId(), d.getId(), start, end, "Chantier", null, null, "chef");
    }

    private static void assertCode(String code, org.assertj.core.api.ThrowableAssert.ThrowingCallable call) {
        assertThatThrownBy(call).isInstanceOfSatisfying(BusinessException.class,
            e -> assertThat(e.getCode()).isEqualTo(code));
    }

    @Test
    @DisplayName("Le budget est facultatif")
    void sansBudget() {
        assertThat(mission.getBudget()).isZero();
        missionRepository.flush();
    }

    /** Les vrais opérateurs ont un compte : User et Driver se désignent l'un l'autre. */
    @Test
    @DisplayName("Réaffecter un opérateur qui a un compte de connexion")
    void operateurAvecCompte() {
        User account = userRepository.save(User.builder().email(UUID.randomUUID() + "@rea.test")
            .password("x").name("Awa").role(UserRole.CONDUCTEUR).build());
        account.setDriver(awa);
        awa.setUser(account);
        driverRepository.saveAndFlush(awa);

        missions.reassign(mission.getId(), autrePelle.getId(), null, "chef");

        assertThat(mission.getVehicle().getId()).isEqualTo(autrePelle.getId());
        assertThat(mission.getDriver().getId()).isEqualTo(awa.getId());
        assertThat(account).hasSameHashCodeAs(account).hasToString(account.toString());
    }

    @Test
    @DisplayName("Annuler libère l'engin, l'opérateur et la période, et garde le motif")
    void annulation() {
        missions.cancelMission(mission.getId(), "  Chantier reporté ", "chef");

        assertThat(mission.getStatus()).isEqualTo(MissionStatus.ANNULEE);
        assertThat(mission.getCancelReason()).isEqualTo("Chantier reporté");
        assertThat(pelle.getStatus()).isEqualTo(VehicleStatus.DISPONIBLE);
        assertThat(awa.getStatus()).isEqualTo(DriverStatus.DISPONIBLE);
        assertThat(audit.findByMission(mission.getId()))
            .anyMatch(e -> e.getEventType() == AuditEventType.MISSION_CANCELLED
                && e.getDetails().contains("Chantier reporté"));
        // La même période se réserve de nouveau, sans conflit.
        assertThat(create(pelle, awa, START, END).getStatus()).isEqualTo(MissionStatus.AFFECTEE);
    }

    @Test
    @DisplayName("Annuler une mission laisse réservés l'engin et l'opérateur attendus ailleurs")
    void annulationAvecAutreMission() {
        create(pelle, awa, START.plusDays(10), END.plusDays(10));
        missions.cancelMission(mission.getId(), "Reporté", "chef");
        assertThat(pelle.getStatus()).isEqualTo(VehicleStatus.RESERVE);
        assertThat(awa.getStatus()).isEqualTo(DriverStatus.RESERVE);
    }

    @Test
    @DisplayName("Annuler ne remet pas en service un engin immobilisé")
    void annulationEnginImmobilise() {
        pelle.setStatus(VehicleStatus.MAINTENANCE);
        missions.cancelMission(mission.getId(), "Engin en panne", "chef");
        assertThat(pelle.getStatus()).isEqualTo(VehicleStatus.MAINTENANCE);
    }

    @Test
    @DisplayName("Motif obligatoire ; une mission partie ou déjà annulée ne s'annule pas")
    void annulationRefusee() {
        assertCode("REASON_REQUIRED", () -> missions.cancelMission(mission.getId(), " ", "chef"));
        mission.setStatus(MissionStatus.EN_COURS);
        assertCode("INVALID_STATE", () -> missions.cancelMission(mission.getId(), "Erreur", "chef"));
        mission.setStatus(MissionStatus.ANNULEE);
        assertCode("INVALID_STATE", () -> missions.cancelMission(mission.getId(), "Erreur", "chef"));
    }

    @Test
    @DisplayName("Changer l'engin réserve le nouveau et libère l'ancien")
    void changerEngin() {
        missions.reassign(mission.getId(), autrePelle.getId(), null, "chef");
        assertThat(mission.getVehicle().getId()).isEqualTo(autrePelle.getId());
        assertThat(mission.getDriver().getId()).isEqualTo(awa.getId());
        assertThat(autrePelle.getStatus()).isEqualTo(VehicleStatus.RESERVE);
        assertThat(pelle.getStatus()).isEqualTo(VehicleStatus.DISPONIBLE);
        assertThat(awa.getStatus()).isEqualTo(DriverStatus.RESERVE);
    }

    @Test
    @DisplayName("Un engin en panne se remplace : la mission repart, la panne demeure")
    void remplacerEnginEnPanne() {
        pelle.setStatus(VehicleStatus.MAINTENANCE);
        missions.reassign(mission.getId(), autrePelle.getId(), null, "chef");
        assertThat(pelle.getStatus()).isEqualTo(VehicleStatus.MAINTENANCE);
        assertThat(mission.getVehicle().getId()).isEqualTo(autrePelle.getId());
    }

    @Test
    @DisplayName("Un autre type d'engin exige un opérateur habilité, changé en même temps")
    void changerEnginEtOperateur() {
        assertCode("DRIVER_NOT_QUALIFIED",
            () -> missions.reassign(mission.getId(), camion.getId(), null, "chef"));
        missions.reassign(mission.getId(), camion.getId(), jean.getId(), "chef");
        assertThat(mission.getDriver().getId()).isEqualTo(jean.getId());
        assertThat(jean.getStatus()).isEqualTo(DriverStatus.RESERVE);
        assertThat(awa.getStatus()).isEqualTo(DriverStatus.DISPONIBLE);
    }

    @Test
    @DisplayName("Engin déjà réservé, immobilisé ou mission partie : réaffectation refusée")
    void reaffectationRefusee() {
        create(autrePelle, driver("Bamba", "Pelle"), START, END);
        assertThatThrownBy(() -> missions.reassign(mission.getId(), autrePelle.getId(), null, "chef"))
            .isInstanceOf(ConflictException.class);

        Vehicle enPanne = vehicle("Pelle");
        enPanne.setStatus(VehicleStatus.HORS_SERVICE);
        assertCode("VEHICLE_UNAVAILABLE",
            () -> missions.reassign(mission.getId(), enPanne.getId(), null, "chef"));

        mission.setStatus(MissionStatus.EN_COURS);
        assertCode("INVALID_STATE",
            () -> missions.reassign(mission.getId(), vehicle("Pelle").getId(), null, "chef"));
        assertThat(mission.getVehicle().getId()).isEqualTo(pelle.getId());
    }
}
