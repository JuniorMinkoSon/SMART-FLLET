package com.smartfleet.smartfleet.api;

import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.repository.DriverRepository;
import com.smartfleet.smartfleet.repository.InspectionRepository;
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
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Départs, retours et contrôles vus de l'API : qui peut agir sur quelle
 * mission, et ce que le conducteur reçoit quand son départ est refusé.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class MissionChecksApiTest {

    private static final String ALL_OK =
        "{\"tyresOk\":true,\"brakesOk\":true,\"lightsOk\":true,\"bodyworkOk\":true}";

    @Autowired MockMvc mvc;
    @Autowired TokenStore tokenStore;
    @Autowired UserRepository userRepository;
    @Autowired DriverRepository driverRepository;
    @Autowired VehicleRepository vehicleRepository;
    @Autowired InspectionRepository inspectionRepository;
    @Autowired MissionService missionService;

    private String mine;
    private String theirs;
    private String myToken;
    private String myVehicleId;
    private String otherVehicleId;
    private String managerToken;

    @BeforeEach
    void setUp() {
        myToken = driverWithMission("Awa Konan", 1);
        mine = lastMissionId;
        myVehicleId = lastVehicleId;
        driverWithMission("Yao Kouassi", 2);
        theirs = lastMissionId;
        otherVehicleId = lastVehicleId;
        managerToken = token(user("Gestionnaire Test", UserRole.GESTIONNAIRE));
    }

    private String lastMissionId;
    private String lastVehicleId;

    private User user(String name, UserRole role) {
        return userRepository.save(User.builder()
            .email(role.getValue() + "-" + UUID.randomUUID() + "@api.test")
            .password("unused").name(name).role(role).enabled(true).build());
    }

    private String token(User user) {
        String token = UUID.randomUUID().toString();
        tokenStore.register(token, user);
        return "Bearer " + token;
    }

    /** Crée un conducteur relié à son compte, un engin, et une mission affectée. */
    private String driverWithMission(String name, int n) {
        User u = user(name, UserRole.CONDUCTEUR);
        Driver d = driverRepository.save(Driver.builder()
            .name(name).email(u.getEmail()).phone("+22507000000" + n).user(u)
            .status(DriverStatus.DISPONIBLE)
            .skills("[\"Pelle\"]").licenseType("C").vehicleCategories("[\"Pelle\"]").build());
        String tag = UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        Vehicle v = vehicleRepository.save(Vehicle.builder()
            .code("API-" + tag).type("Pelle").licensePlate("CI-API-" + tag)
            .status(VehicleStatus.DISPONIBLE)
            .initialKm(100).currentKm(100).engineHours(10).fuelLevel(90).build());
        lastVehicleId = v.getId();
        lastMissionId = missionService.createMission(v.getId(), d.getId(),
            LocalDateTime.of(2027, 4, 1, 8, 0), LocalDateTime.of(2027, 4, 3, 18, 0),
            "Chantier API", null, 500_000L, "tester").getId();
        return token(u);
    }

    private static String reading(int km, String checklist, String anomaly) {
        return "{\"km\":" + km + ",\"engineHours\":12,\"fuel\":80,\"checklist\":" + checklist
            + (anomaly == null ? "" : ",\"anomaly\":\"" + anomaly + "\"") + "}";
    }

    @Test
    @DisplayName("Un conducteur ne démarre ni ne consulte la mission d'un autre")
    void missionDUnAutre() throws Exception {
        mvc.perform(post("/api/missions/" + theirs + "/start").header("Authorization", myToken)
                .contentType(MediaType.APPLICATION_JSON).content(reading(150, ALL_OK, null)))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.code").value("MISSION_NOT_ASSIGNED_TO_YOU"));

        mvc.perform(get("/api/missions/" + theirs).header("Authorization", myToken))
            .andExpect(status().isForbidden());
        mvc.perform(get("/api/missions/" + mine).header("Authorization", myToken))
            .andExpect(status().isOk());
    }

    @Test
    @DisplayName("Un départ sans checklist est refusé")
    void checklistObligatoire() throws Exception {
        mvc.perform(post("/api/missions/" + mine + "/start").header("Authorization", myToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"km\":150,\"engineHours\":12,\"fuel\":80}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    @DisplayName("Un départ bloqué répond 409 et garde la trace du contrôle")
    void departBloque() throws Exception {
        String brakesKo = "{\"tyresOk\":true,\"brakesOk\":false,\"lightsOk\":true,\"bodyworkOk\":true}";
        mvc.perform(post("/api/missions/" + mine + "/start").header("Authorization", myToken)
                .contentType(MediaType.APPLICATION_JSON).content(reading(150, brakesKo, "Pedale molle")))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("DEPARTURE_BLOCKED"));

        assertThat(inspectionRepository.findByMission_IdOrderByCreatedAtDesc(mine))
            .singleElement()
            .satisfies(i -> assertThat(i.getResult()).isEqualTo(InspectionResult.CRITIQUE));
    }

    @Test
    @DisplayName("Départ et retour nominaux, puis validation avec motif par le gestionnaire")
    void parcoursNominal() throws Exception {
        mvc.perform(post("/api/missions/" + mine + "/start").header("Authorization", myToken)
                .contentType(MediaType.APPLICATION_JSON).content(reading(150, ALL_OK, null)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("EN_COURS"));
        mvc.perform(post("/api/missions/" + mine + "/return").header("Authorization", myToken)
                .contentType(MediaType.APPLICATION_JSON).content(reading(260, ALL_OK, null)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("CONTROLE"));
        mvc.perform(post("/api/missions/" + mine + "/validate").header("Authorization", managerToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"isConform\":false,\"reason\":\"Godet fissure\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("CLOTUREE"));

        mvc.perform(get("/api/inspections?missionId=" + mine).header("Authorization", managerToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(2))
            .andExpect(jsonPath("$[0].inspectorName").value("Awa Konan"));
    }

    @Test
    @DisplayName("Un conducteur ne contrôle que l'engin de sa mission")
    void controleConducteur() throws Exception {
        String other = "{\"vehicleId\":\"" + otherVehicleId + "\",\"missionId\":\"" + mine
            + "\",\"type\":\"QUOTIDIEN\",\"tyresOk\":true,\"brakesOk\":false,\"lightsOk\":true,\"bodyworkOk\":true}";
        mvc.perform(post("/api/inspections").header("Authorization", myToken)
                .contentType(MediaType.APPLICATION_JSON).content(other))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("VEHICLE_MISMATCH"));

        String noMission = "{\"vehicleId\":\"" + otherVehicleId
            + "\",\"type\":\"QUOTIDIEN\",\"tyresOk\":true,\"brakesOk\":false,\"lightsOk\":true,\"bodyworkOk\":true}";
        mvc.perform(post("/api/inspections").header("Authorization", myToken)
                .contentType(MediaType.APPLICATION_JSON).content(noMission))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("MISSION_REQUIRED"));

        String own = "{\"vehicleId\":\"" + myVehicleId + "\",\"missionId\":\"" + mine
            + "\",\"type\":\"QUOTIDIEN\",\"tyresOk\":true,\"brakesOk\":true,\"lightsOk\":true,\"bodyworkOk\":true}";
        mvc.perform(post("/api/inspections").header("Authorization", myToken)
                .contentType(MediaType.APPLICATION_JSON).content(own))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.inspectorName").value("Awa Konan"));
    }
}
