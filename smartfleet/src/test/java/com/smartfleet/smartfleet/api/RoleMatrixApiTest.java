package com.smartfleet.smartfleet.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.repository.DriverRepository;
import com.smartfleet.smartfleet.repository.UserRepository;
import com.smartfleet.smartfleet.repository.VehicleRepository;
import com.smartfleet.smartfleet.security.TokenStore;
import com.smartfleet.smartfleet.service.MissionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

import static com.smartfleet.smartfleet.entity.UserRole.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Matrice des droits : chaque route de l'API, appelée par chacun des quatre
 * profils (administrateur, chef de projet, opérateur, direction générale).
 *
 * <p>Un profil non autorisé doit recevoir le refus d'accès (403
 * {@code FORBIDDEN}). Un profil autorisé doit passer le contrôle d'accès : la
 * réponse peut ensuite être un refus métier (400, 404, 409, ou 403 avec un autre
 * code, comme {@code MISSION_NOT_ASSIGNED_TO_YOU}), mais jamais {@code FORBIDDEN}.
 *
 * <p>Les corps de requête sont valides : la validation des corps passe avant le
 * contrôle d'accès, et un corps invalide masquerait un droit manquant derrière
 * un 400.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class RoleMatrixApiTest {

    private static final Set<UserRole> ALL = EnumSet.allOf(UserRole.class);
    private static final Set<UserRole> MANAGE = EnumSet.of(ADMIN, GESTIONNAIRE);
    private static final Set<UserRole> READ = EnumSet.of(ADMIN, GESTIONNAIRE, DG);
    private static final Set<UserRole> FIELD = EnumSet.of(ADMIN, GESTIONNAIRE, CONDUCTEUR);

    private static final String ALL_OK =
        "{\"tyresOk\":true,\"brakesOk\":true,\"lightsOk\":true,\"bodyworkOk\":true}";

    @Autowired MockMvc mvc;
    private final ObjectMapper json = new ObjectMapper();
    @Autowired TokenStore tokenStore;
    @Autowired UserRepository userRepository;
    @Autowired DriverRepository driverRepository;
    @Autowired VehicleRepository vehicleRepository;
    @Autowired MissionService missionService;

    private final Map<UserRole, String> tokens = new EnumMap<>(UserRole.class);
    private final Map<String, String> ids = new java.util.HashMap<>();

    @BeforeEach
    void setUp() {
        for (UserRole role : UserRole.values()) {
            if (role != CONDUCTEUR) tokens.put(role, token(user(role)));
        }
        User operator = user(CONDUCTEUR);
        tokens.put(CONDUCTEUR, token(operator));
        Driver driver = driverRepository.save(Driver.builder()
            .name("Opérateur Matrice").email(operator.getEmail()).phone("+2250700000099")
            .user(operator).status(DriverStatus.DISPONIBLE)
            .skills("[\"Pelle\"]").licenseType("C").vehicleCategories("[\"Pelle\"]").build());
        Vehicle vehicle = vehicleRepository.save(Vehicle.builder()
            .code("MTX-" + tag()).type("Pelle").licensePlate("CI-MTX-" + tag())
            .status(VehicleStatus.DISPONIBLE)
            .initialKm(1000).currentKm(1000).engineHours(100).fuelLevel(80).build());
        String mission = missionService.createMission(vehicle.getId(), driver.getId(),
            LocalDateTime.of(2027, 6, 1, 8, 0), LocalDateTime.of(2027, 6, 3, 18, 0),
            "Chantier matrice", null, 100_000L, "tester").getId();

        ids.put("{vehicle}", vehicle.getId());
        ids.put("{driver}", driver.getId());
        ids.put("{mission}", mission);
        ids.put("{user}", operator.getId());
        ids.put("{tag}", tag());
    }

    private static String tag() {
        return UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }

    private User user(UserRole role) {
        return userRepository.save(User.builder()
            .email(role.getValue() + "-" + UUID.randomUUID() + "@matrice.test")
            .password("unused").name("Compte " + role).role(role).enabled(true).build());
    }

    private String token(User user) {
        String token = UUID.randomUUID().toString();
        tokenStore.register(token, user);
        return "Bearer " + token;
    }

    private static Arguments route(String method, String path, String body, Set<UserRole> allowed) {
        return Arguments.of(method + " " + path, method, path, body, allowed);
    }

    static Stream<Arguments> routes() {
        String reading = "{\"km\":1010,\"engineHours\":101,\"fuel\":70,\"checklist\":" + ALL_OK + "}";
        return Stream.of(
            // Consultation
            route("GET", "/api/vehicles", null, ALL),
            route("GET", "/api/vehicles/available", null, ALL),
            route("GET", "/api/vehicles/{vehicle}", null, ALL),
            route("GET", "/api/missions", null, READ),
            route("GET", "/api/missions/me", null, EnumSet.of(CONDUCTEUR)),
            route("GET", "/api/missions/availability?start=2027-07-01&end=2027-07-02", null, READ),
            route("GET", "/api/missions/{mission}", null, ALL),
            route("GET", "/api/drivers", null, READ),
            route("GET", "/api/drivers/{driver}", null, READ),
            route("GET", "/api/drivers/available", null, MANAGE),
            route("GET", "/api/drivers/me", null, ALL),
            route("GET", "/api/alerts", null, READ),
            route("GET", "/api/alerts/me", null, EnumSet.of(CONDUCTEUR)),
            route("GET", "/api/fuel-entries", null, READ),
            route("GET", "/api/inspections", null, READ),
            route("GET", "/api/maintenances", null, READ),
            route("GET", "/api/reports", null, READ),
            route("GET", "/api/reports/export/csv", null, READ),
            route("GET", "/api/reports/costs", null, READ),
            route("GET", "/api/audit", null, EnumSet.of(ADMIN)),
            route("GET", "/api/audit/me", null, ALL),
            route("GET", "/api/audit/mission/{mission}", null, READ),
            route("GET", "/api/users", null, EnumSet.of(ADMIN)),
            route("GET", "/api/users/{user}", null, MANAGE),
            route("GET", "/api/auth/me", null, ALL),

            // Engins
            route("POST", "/api/vehicles", "{\"code\":\"NEW-{tag}\",\"type\":\"Pelle\","
                + "\"licensePlate\":\"CI-NEW-{tag}\",\"initialKm\":0,\"fuelLevel\":50}", MANAGE),
            route("PUT", "/api/vehicles/{vehicle}", "{\"code\":\"UPD-{tag}\",\"type\":\"Pelle\","
                + "\"licensePlate\":\"CI-UPD-{tag}\"}", MANAGE),
            route("POST", "/api/vehicles/{vehicle}/archive", "{\"reason\":\"Réforme\"}", MANAGE),
            route("POST", "/api/vehicles/{vehicle}/restore", null, MANAGE),
            route("DELETE", "/api/vehicles/{vehicle}", null, EnumSet.of(ADMIN)),

            // Missions
            route("POST", "/api/missions", "{\"vehicleId\":\"{vehicle}\",\"driverId\":\"{driver}\","
                + "\"startDate\":\"2027-09-01\",\"endDate\":\"2027-09-02\",\"site\":\"Matrice\",\"budget\":100000}", MANAGE),
            route("POST", "/api/missions/{mission}/assign-driver/{driver}", null, MANAGE),
            route("POST", "/api/missions/{mission}/reassign", "{\"driverId\":\"{driver}\"}", MANAGE),
            route("POST", "/api/missions/{mission}/cancel", "{\"reason\":\"Chantier reporté\"}", MANAGE),
            route("POST", "/api/missions/{mission}/start", reading, EnumSet.of(CONDUCTEUR)),
            route("POST", "/api/missions/{mission}/return", reading, EnumSet.of(CONDUCTEUR)),
            route("POST", "/api/missions/{mission}/validate", "{\"conform\":true}", MANAGE),

            // Opérateurs
            route("POST", "/api/drivers", "{\"name\":\"Nouvel opérateur\",\"email\":\"op-{tag}@matrice.test\","
                + "\"phone\":\"+2250100000000\",\"licenseType\":\"C\",\"vehicleCategories\":[\"Pelle\"]}", MANAGE),
            route("POST", "/api/drivers/{driver}/reset-password", null, MANAGE),

            // Terrain : carburant et contrôles
            route("POST", "/api/fuel-entries?missionId={mission}",
                "{\"quantity\":20,\"cost\":15000,\"station\":\"Station test\"}", FIELD),
            route("GET", "/api/fuel-entries/me", null, EnumSet.of(CONDUCTEUR)),
            route("DELETE", "/api/fuel-entries/absent", null, MANAGE),
            route("POST", "/api/inspections", "{\"vehicleId\":\"{vehicle}\",\"type\":\"QUOTIDIEN\","
                + "\"tyresOk\":true,\"brakesOk\":true,\"lightsOk\":true,\"bodyworkOk\":true,"
                + "\"kmReading\":1000}", FIELD),

            // Atelier
            route("POST", "/api/maintenances", "{\"vehicleId\":\"{vehicle}\",\"type\":\"PREVENTIVE\","
                + "\"description\":\"Vidange\"}", MANAGE),
            route("POST", "/api/maintenances/absent/start", null, MANAGE),
            route("POST", "/api/maintenances/absent/complete", "{}", MANAGE),
            route("POST", "/api/maintenances/absent/cancel", null, MANAGE),

            // Dépenses
            route("GET", "/api/expenses", null, READ),
            route("POST", "/api/expenses", "{\"vehicleId\":\"{vehicle}\",\"category\":\"PEAGE\","
                + "\"label\":\"Péage\",\"amount\":2500,\"date\":\"2026-01-15\"}", FIELD),
            route("GET", "/api/expenses/me", null, EnumSet.of(CONDUCTEUR)),
            route("DELETE", "/api/expenses/absent", null, MANAGE),

            // Phase 2 : incidents, entretiens programmés, locations
            route("GET", "/api/incidents", null, READ),
            route("GET", "/api/incidents/me", null, EnumSet.of(CONDUCTEUR)),
            route("POST", "/api/incidents", "{\"vehicleId\":\"{vehicle}\",\"missionId\":\"{mission}\","
                + "\"type\":\"PANNE\",\"description\":\"Fuite\"}", FIELD),
            route("POST", "/api/incidents/absent/workshop", null, MANAGE),
            route("POST", "/api/incidents/absent/resolve", "{\"resolution\":\"Fait\"}", MANAGE),
            route("GET", "/api/maintenance-plans", null, READ),
            route("POST", "/api/maintenance-plans",
                "{\"vehicleId\":\"{vehicle}\",\"label\":\"Vidange\",\"everyHours\":250}", MANAGE),
            route("DELETE", "/api/maintenance-plans/absent", null, MANAGE),
            route("GET", "/api/rentals?from=2026-01-01&to=2026-01-31", null, READ),
            route("POST", "/api/rentals",
                "{\"vehicleId\":\"{vehicle}\",\"from\":\"2026-01-01\",\"to\":\"2026-01-31\"}", MANAGE),

            // GPS et envoi des rapports
            route("GET", "/api/gps", null, READ),
            route("GET", "/api/gps/trackers/{vehicle}/day?date=2026-01-01", null, READ),
            route("PUT", "/api/gps/trackers/{vehicle}", "{\"deviceId\":\"GPS-{tag}\"}", MANAGE),
            route("DELETE", "/api/gps/trackers/absent", null, MANAGE),
            route("GET", "/api/reports/schedule", null, MANAGE),
            route("PUT", "/api/reports/schedule",
                "{\"enabled\":false,\"frequency\":\"MENSUEL\",\"recipients\":[]}", MANAGE),
            route("POST", "/api/reports/schedule/send", null, MANAGE),

            // Documents des engins
            route("GET", "/api/vehicle-documents?vehicleId={vehicle}", null, READ),
            route("GET", "/api/vehicle-documents/absent/file", null, READ),
            route("DELETE", "/api/vehicle-documents/absent", null, MANAGE),

            // Comptes
            route("POST", "/api/users", "{\"email\":\"cpt-{tag}@matrice.test\",\"password\":\"motdepasse\","
                + "\"name\":\"Compte\",\"role\":\"DG\"}", EnumSet.of(ADMIN)),
            route("DELETE", "/api/users/absent", null, EnumSet.of(ADMIN)),
            route("PUT", "/api/users/{user}/status", "{\"enabled\":true}", EnumSet.of(ADMIN)),
            route("PUT", "/api/users/{user}/password", "{\"password\":\"provisoire-1\"}", EnumSet.of(ADMIN)),
            route("PUT", "/api/auth/password",
                "{\"currentPassword\":\"faux-mdp-1\",\"newPassword\":\"nouveau-mdp\"}", ALL),
            route("GET", "/api/auth/options", null, ALL)
        );
    }

    private String fill(String template) {
        if (template == null) return null;
        String out = template;
        for (Map.Entry<String, String> e : ids.entrySet()) out = out.replace(e.getKey(), e.getValue());
        return out;
    }

    private MockHttpServletResponse call(UserRole role, String method, String path, String body)
        throws Exception {
        MockHttpServletRequestBuilder req = request(HttpMethod.valueOf(method), fill(path))
            .header("Authorization", tokens.get(role));
        if (body != null) req = req.contentType(MediaType.APPLICATION_JSON).content(fill(body));
        return mvc.perform(req).andReturn().getResponse();
    }

    private boolean deniedAccess(MockHttpServletResponse res) throws Exception {
        if (res.getStatus() != 403) return false;
        JsonNode body = json.readTree(res.getContentAsString());
        return "FORBIDDEN".equals(body.path("code").asText());
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("routes")
    @DisplayName("Chaque route n'est ouverte qu'aux profils prévus")
    void matrice(String name, String method, String path, String body, Set<UserRole> allowed)
        throws Exception {
        List<String> errors = new ArrayList<>();
        // Les profils refusés d'abord : un appel autorisé (suppression,
        // archivage) ne doit pas changer l'état vu par les suivants.
        for (UserRole role : UserRole.values()) {
            if (allowed.contains(role)) continue;
            MockHttpServletResponse res = call(role, method, path, body);
            if (!deniedAccess(res)) {
                errors.add(role + " aurait dû être refusé, reçu " + res.getStatus()
                    + " " + res.getContentAsString());
            }
        }
        for (UserRole role : allowed) {
            MockHttpServletResponse res = call(role, method, path, body);
            if (deniedAccess(res)) errors.add(role + " aurait dû passer, reçu 403 FORBIDDEN");
        }
        assertThat(errors).as(name).isEmpty();
    }

    @Test
    @DisplayName("La direction générale charge toutes les données de sa vue de synthèse")
    void vueDeSynthese() throws Exception {
        for (String path : List.of("/api/vehicles", "/api/missions", "/api/drivers", "/api/alerts",
            "/api/fuel-entries", "/api/inspections", "/api/maintenances", "/api/reports", "/api/reports/costs",
            "/api/expenses")) {
            mvc.perform(get(path).header("Authorization", tokens.get(DG)))
                .andExpect(status().isOk());
        }
    }

    @Test
    @DisplayName("L'administrateur crée un compte DG, qui se connecte avec ce rôle")
    void compteDirection() throws Exception {
        String email = "dg-" + tag().toLowerCase() + "@matrice.test";
        mvc.perform(post("/api/users").header("Authorization", tokens.get(ADMIN))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"direction-2027\","
                    + "\"name\":\"Direction\",\"role\":\"dg\"}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.role").value("DG"));

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"direction-2027\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.role").value("DG"));
    }

    @Test
    @DisplayName("Création de compte : opérateur renvoyé vers Opérateurs, rôle inconnu refusé")
    void rolesDeCompte() throws Exception {
        String base = "{\"email\":\"x-" + tag().toLowerCase() + "@matrice.test\","
            + "\"password\":\"motdepasse\",\"name\":\"X\",\"role\":\"";
        mvc.perform(post("/api/users").header("Authorization", tokens.get(ADMIN))
                .contentType(MediaType.APPLICATION_JSON).content(base + "CONDUCTEUR\"}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("OPERATOR_NEEDS_DRIVER_SHEET"));
        mvc.perform(post("/api/users").header("Authorization", tokens.get(ADMIN))
                .contentType(MediaType.APPLICATION_JSON).content(base + "DIRECTEUR\"}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("INVALID_ROLE"));
        mvc.perform(post("/api/users").header("Authorization", tokens.get(ADMIN))
                .contentType(MediaType.APPLICATION_JSON)
                .content(base.replace("motdepasse", "court") + "DG\"}"))
            .andExpect(status().isBadRequest());
    }
}
