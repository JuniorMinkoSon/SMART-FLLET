package com.smartfleet.smartfleet.api;

import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.repository.DriverRepository;
import com.smartfleet.smartfleet.repository.MissionRepository;
import com.smartfleet.smartfleet.repository.UserRepository;
import com.smartfleet.smartfleet.repository.VehicleRepository;
import com.smartfleet.smartfleet.security.TokenStore;
import com.smartfleet.smartfleet.service.MissionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Pleins et dépenses saisis sur le terrain (CDC §5.5) : date, compteur, appartenance, journal. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class FieldCostsApiTest {

    @Autowired MockMvc mvc;
    @Autowired TokenStore tokenStore;
    @Autowired UserRepository userRepository;
    @Autowired DriverRepository driverRepository;
    @Autowired VehicleRepository vehicleRepository;
    @Autowired MissionRepository missionRepository;
    @Autowired MissionService missionService;

    private String manager;
    private String operator;
    private String other;
    private Mission mission;

    @BeforeEach
    void setUp() {
        manager = token(user(UserRole.GESTIONNAIRE));
        User op = user(UserRole.CONDUCTEUR);
        User op2 = user(UserRole.CONDUCTEUR);
        operator = token(op);
        other = token(op2);
        driver(op2);
        String tag = UUID.randomUUID().toString().substring(0, 8);
        Vehicle v = vehicleRepository.save(Vehicle.builder().code("TER-" + tag).type("Pelle")
            .licensePlate("CI-" + tag).status(VehicleStatus.DISPONIBLE)
            .initialKm(1000).currentKm(1000).engineHours(10).fuelLevel(90).build());
        mission = missionService.createMission(v.getId(), driver(op).getId(),
            LocalDateTime.of(2027, 5, 1, 0, 0), LocalDateTime.of(2027, 5, 3, 23, 59), "Terrain", null, 0L, "chef");
        mission.setStatus(MissionStatus.EN_COURS);
        mission.setDepartureKm(1000);
    }

    private User user(UserRole role) {
        return userRepository.save(User.builder().email(UUID.randomUUID() + "@terrain.test")
            .password("unused").name("Compte " + role).role(role).enabled(true).build());
    }

    private Driver driver(User u) {
        return driverRepository.save(Driver.builder().name(u.getName()).email(u.getEmail()).user(u)
            .phone("+2250700000000").status(DriverStatus.DISPONIBLE).licenseType("C")
            .skills("[]").vehicleCategories("[\"Pelle\"]").build());
    }

    private String token(User user) {
        String token = UUID.randomUUID().toString();
        tokenStore.register(token, user);
        return "Bearer " + token;
    }

    private ResultActions fuel(String who, String extra) throws Exception {
        return mvc.perform(post("/api/fuel-entries").param("missionId", mission.getId())
            .header("Authorization", who).contentType(MediaType.APPLICATION_JSON)
            .content("{\"quantity\":40.5,\"cost\":30000,\"station\":\"Total Marcory\"" + extra + "}"));
    }

    private ResultActions expense(String who, String category, String missionId) throws Exception {
        return mvc.perform(post("/api/expenses").header("Authorization", who)
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"category\":\"" + category + "\",\"label\":\"Pont\",\"amount\":1500,\"date\":\""
                + LocalDate.now() + "\"" + (missionId == null ? "" : ",\"missionId\":\"" + missionId + "\"") + "}"));
    }

    @Test
    @DisplayName("L'opérateur saisit son plein, daté et avec compteur ; il figure dans son historique")
    void pleinOperateur() throws Exception {
        LocalDate day = LocalDate.now().minusDays(3);
        fuel(operator, ",\"date\":\"" + day + "\",\"km\":1120")
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.date").value(day.toString()))
            .andExpect(jsonPath("$.km").value(1120));
        mvc.perform(get("/api/fuel-entries/me").header("Authorization", operator))
            .andExpect(jsonPath("$", hasSize(1)));
        mvc.perform(get("/api/fuel-entries/me").header("Authorization", other))
            .andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(get("/api/audit/me").header("Authorization", operator))
            .andExpect(jsonPath("$[*].eventType", hasItem("FUEL_RECORDED")));
    }

    @Test
    @DisplayName("Un plein saisi en retard compte dans le mois où il a été fait")
    void pleinDateDansSaPeriode() throws Exception {
        fuel(manager, ",\"date\":\"2026-01-15\"").andExpect(status().isCreated());
        mvc.perform(get("/api/reports/costs?from=2026-01-01&to=2026-01-31").header("Authorization", manager))
            .andExpect(jsonPath("$.totals.fuel").value(greaterThanOrEqualTo(30000)));
    }

    @Test
    @DisplayName("Sans date, le plein est du jour")
    void dateParDefaut() throws Exception {
        fuel(operator, "").andExpect(jsonPath("$.date").value(LocalDate.now().toString()));
    }

    @Test
    @DisplayName("Compteur hors mission, date future, montant ou quantité nuls : refusés")
    void saisiesRefusees() throws Exception {
        fuel(operator, ",\"km\":900").andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("INVALID_COUNTER"));
        mission.setArrivalKm(1200);
        fuel(operator, ",\"km\":1300").andExpect(jsonPath("$.code").value("INVALID_COUNTER"));
        fuel(operator, ",\"date\":\"" + LocalDate.now().plusDays(1) + "\"")
            .andExpect(jsonPath("$.code").value("FUTURE_DATE"));
        for (String zero : new String[] {"\"quantity\":0,\"cost\":5000", "\"quantity\":5,\"cost\":0"}) {
            mvc.perform(post("/api/fuel-entries").param("missionId", mission.getId())
                    .header("Authorization", operator).contentType(MediaType.APPLICATION_JSON)
                    .content("{" + zero + ",\"station\":\"X\"}"))
                .andExpect(status().isBadRequest());
        }
    }

    @Test
    @DisplayName("Un opérateur ne saisit rien sur la mission d'un autre, ni sur une mission clôturée")
    void appartenance() throws Exception {
        fuel(other, "").andExpect(status().isForbidden())
            .andExpect(jsonPath("$.code").value("MISSION_NOT_ASSIGNED_TO_YOU"));
        expense(other, "PEAGE", mission.getId()).andExpect(status().isForbidden())
            .andExpect(jsonPath("$.code").value("MISSION_NOT_ASSIGNED_TO_YOU"));

        mission.setStatus(MissionStatus.CLOTUREE);
        fuel(operator, "").andExpect(status().isConflict());
        expense(operator, "PEAGE", mission.getId()).andExpect(status().isConflict());
        // Le chef de projet, lui, peut encore saisir un reçu arrivé tard.
        fuel(manager, "").andExpect(status().isCreated());

        mission.setStatus(MissionStatus.ANNULEE);
        fuel(manager, "").andExpect(status().isConflict());
        expense(manager, "PEAGE", mission.getId()).andExpect(status().isConflict());
    }

    @Test
    @DisplayName("L'opérateur saisit un péage sur sa mission et ne relit que ses saisies")
    void depenseOperateur() throws Exception {
        expense(operator, "PEAGE", mission.getId()).andExpect(status().isCreated())
            .andExpect(jsonPath("$.vehicleId").value(mission.getVehicle().getId()));
        expense(manager, "LOCATION", mission.getId()).andExpect(status().isCreated());
        mvc.perform(get("/api/expenses/me").header("Authorization", operator))
            .andExpect(jsonPath("$", hasSize(1)))
            .andExpect(jsonPath("$[0].category").value("PEAGE"));
        expense(operator, "PEAGE", null).andExpect(jsonPath("$.code").value("MISSION_REQUIRED"));
        expense(operator, "LOCATION", mission.getId())
            .andExpect(jsonPath("$.code").value("CATEGORY_NOT_ALLOWED"));
    }

    @Test
    @DisplayName("Le chef de projet retire un plein erroné, le journal en garde la trace")
    void suppression() throws Exception {
        String body = fuel(manager, "").andReturn().getResponse().getContentAsString();
        String id = body.replaceAll("(?s)^\\{\"id\":\"([^\"]+)\".*", "$1");
        mvc.perform(delete("/api/fuel-entries/" + id).header("Authorization", manager))
            .andExpect(status().isNoContent());
        mvc.perform(get("/api/fuel-entries").param("missionId", mission.getId()).header("Authorization", manager))
            .andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(get("/api/audit/mission/" + mission.getId()).header("Authorization", manager))
            .andExpect(jsonPath("$[*].eventType", hasItem("FUEL_DELETED")));
    }
}
