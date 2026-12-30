package com.smartfleet.smartfleet.api;

import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.repository.DriverRepository;
import com.smartfleet.smartfleet.repository.FuelEntryRepository;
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

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Dépenses d'exploitation (CDC §5.5) : rattachement à l'engin et à la
 * mission, contrôles de saisie, consultation par période, suppression.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class ExpenseApiTest {

    @Autowired MockMvc mvc;
    @Autowired TokenStore tokenStore;
    @Autowired UserRepository userRepository;
    @Autowired DriverRepository driverRepository;
    @Autowired VehicleRepository vehicleRepository;
    @Autowired MissionService missionService;
    @Autowired MissionRepository missionRepository;
    @Autowired FuelEntryRepository fuelEntryRepository;

    private String manager;
    private String admin;
    private String vehicleId;
    private String otherVehicleId;
    private String missionId;

    @BeforeEach
    void setUp() {
        manager = token(user("Awa Konan", UserRole.GESTIONNAIRE));
        admin = token(user("Admin Dépenses", UserRole.ADMIN));
        vehicleId = vehicle().getId();
        otherVehicleId = vehicle().getId();
        User op = user("Opérateur Dépenses", UserRole.CONDUCTEUR);
        Driver d = driverRepository.save(Driver.builder()
            .name("Opérateur Dépenses").email(op.getEmail()).phone("+2250700000077").user(op)
            .status(DriverStatus.DISPONIBLE)
            .skills("[\"Pelle\"]").licenseType("C").vehicleCategories("[\"Pelle\"]").build());
        missionId = missionService.createMission(vehicleId, d.getId(),
            LocalDateTime.of(2027, 5, 1, 8, 0), LocalDateTime.of(2027, 5, 3, 18, 0),
            "Chantier Dépenses", null, 300_000L, "tester").getId();
    }

    private User user(String name, UserRole role) {
        return userRepository.save(User.builder()
            .email(role.getValue() + "-" + UUID.randomUUID() + "@depenses.test")
            .password("unused").name(name).role(role).enabled(true).build());
    }

    private String token(User user) {
        String token = UUID.randomUUID().toString();
        tokenStore.register(token, user);
        return "Bearer " + token;
    }

    private Vehicle vehicle() {
        String tag = UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        return vehicleRepository.save(Vehicle.builder()
            .code("DEP-" + tag).type("Pelle").licensePlate("CI-DEP-" + tag)
            .status(VehicleStatus.DISPONIBLE)
            .initialKm(100).currentKm(100).engineHours(10).fuelLevel(90).build());
    }

    private static String body(String vehicle, String mission, String category, long amount, String date) {
        return "{" + (vehicle == null ? "" : "\"vehicleId\":\"" + vehicle + "\",")
            + (mission == null ? "" : "\"missionId\":\"" + mission + "\",")
            + (category == null ? "" : "\"category\":\"" + category + "\",")
            + "\"label\":\"Péage autoroute du Nord\",\"amount\":" + amount
            + ",\"date\":\"" + date + "\",\"reference\":\"REC-0042\"}";
    }

    private ResultActions record(String json) throws Exception {
        return mvc.perform(post("/api/expenses").header("Authorization", manager)
            .contentType(MediaType.APPLICATION_JSON).content(json));
    }

    @Test
    @DisplayName("Une dépense de mission prend l'engin de la mission et entre dans son historique")
    void depenseDeMission() throws Exception {
        record(body(null, missionId, "PEAGE", 2_500, "2026-03-02"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.vehicleId").value(vehicleId))
            .andExpect(jsonPath("$.missionId").value(missionId))
            .andExpect(jsonPath("$.missionCode").exists())
            .andExpect(jsonPath("$.category").value("PEAGE"))
            .andExpect(jsonPath("$.amount").value(2500))
            .andExpect(jsonPath("$.date").value("2026-03-02"))
            .andExpect(jsonPath("$.reference").value("REC-0042"))
            .andExpect(jsonPath("$.createdByName").value("Awa Konan"));

        mvc.perform(get("/api/audit/mission/" + missionId).header("Authorization", manager))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[*].eventType", hasItem("EXPENSE_RECORDED")));
    }

    @Test
    @DisplayName("Un plein porte l'engin de sa mission, sans quoi le carburant n'est imputé à aucun engin")
    void pleinRattacheALEngin() throws Exception {
        FuelEntry entry = fuelEntryRepository.save(FuelEntry.builder()
            .mission(missionRepository.findById(missionId).orElseThrow())
            .quantity(60.0).cost(48_000).station("Total Yopougon").build());

        mvc.perform(get("/api/fuel-entries").param("missionId", missionId).header("Authorization", manager))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].id").value(entry.getId()))
            .andExpect(jsonPath("$[0].missionId").value(missionId))
            .andExpect(jsonPath("$[0].vehicleId").value(vehicleId));
    }

    @Test
    @DisplayName("Engin obligatoire, et cohérent avec la mission")
    void rattachement() throws Exception {
        record(body(null, null, "PIECES", 10_000, "2026-03-02"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("VEHICLE_REQUIRED"));
        record(body(otherVehicleId, missionId, "PEAGE", 2_500, "2026-03-02"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("VEHICLE_MISMATCH"));
        record(body(otherVehicleId, null, "PIECES", 45_000, "2026-03-02"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.missionId").doesNotExist());
    }

    @Test
    @DisplayName("Montant positif, type connu, date passée")
    void controlesDeSaisie() throws Exception {
        record(body(vehicleId, null, "LAVAGE", 0, "2026-03-02"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        record(body(vehicleId, null, null, 5_000, "2026-03-02"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        // Le carburant se saisit en pleins (avec les litres), pas en dépense.
        record(body(vehicleId, null, "CARBURANT", 5_000, "2026-03-02"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("MALFORMED_REQUEST"));
        record(body(vehicleId, null, "LAVAGE", 5_000, LocalDate.now().plusDays(1).toString()))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("FUTURE_DATE"));
    }

    @Test
    @DisplayName("Consultation par engin, par mission et par période")
    void filtres() throws Exception {
        record(body(null, missionId, "PEAGE", 2_500, "2026-02-10")).andExpect(status().isCreated());
        record(body(vehicleId, null, "LAVAGE", 7_000, "2026-03-05")).andExpect(status().isCreated());
        record(body(otherVehicleId, null, "PIECES", 45_000, "2026-03-20")).andExpect(status().isCreated());

        mvc.perform(get("/api/expenses").param("vehicleId", vehicleId).header("Authorization", manager))
            .andExpect(jsonPath("$", hasSize(2)))
            // La plus récente d'abord.
            .andExpect(jsonPath("$[0].date").value("2026-03-05"));
        mvc.perform(get("/api/expenses").param("missionId", missionId).header("Authorization", manager))
            .andExpect(jsonPath("$", hasSize(1)))
            .andExpect(jsonPath("$[0].category").value("PEAGE"));
        mvc.perform(get("/api/expenses").param("from", "2026-03-01").param("to", "2026-03-31")
                .param("vehicleId", vehicleId).header("Authorization", manager))
            .andExpect(jsonPath("$", hasSize(1)))
            .andExpect(jsonPath("$[0].amount").value(7000));

        mvc.perform(get("/api/expenses").param("from", "2026-04-01").param("to", "2026-03-01")
                .header("Authorization", manager))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("INVALID_PERIOD"));
        mvc.perform(get("/api/expenses").param("from", "hier").header("Authorization", manager))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("INVALID_PARAMETER"));
    }

    @Test
    @DisplayName("Suppression d'une saisie erronée, tracée au journal de la mission")
    void suppression() throws Exception {
        String id = com.jayway.jsonpath.JsonPath.read(
            record(body(null, missionId, "AUTRE", 12_000, "2026-03-02"))
                .andReturn().getResponse().getContentAsString(), "$.id");

        mvc.perform(delete("/api/expenses/" + id).header("Authorization", manager))
            .andExpect(status().isNoContent());
        mvc.perform(get("/api/expenses").param("missionId", missionId).header("Authorization", manager))
            .andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(get("/api/audit/mission/" + missionId).header("Authorization", manager))
            .andExpect(jsonPath("$[*].eventType", hasItem("EXPENSE_DELETED")));
        mvc.perform(delete("/api/expenses/" + id).header("Authorization", manager))
            .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Un engin qui a des dépenses ne peut plus être supprimé")
    void historiqueEngin() throws Exception {
        record(body(otherVehicleId, null, "PIECES", 45_000, "2026-03-02")).andExpect(status().isCreated());

        mvc.perform(delete("/api/vehicles/" + otherVehicleId).header("Authorization", admin))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("VEHICLE_HAS_HISTORY"))
            .andExpect(jsonPath("$.message", containsString("1 dépense")));
    }
}
