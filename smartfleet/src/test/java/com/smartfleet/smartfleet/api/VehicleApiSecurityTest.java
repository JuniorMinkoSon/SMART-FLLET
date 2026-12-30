package com.smartfleet.smartfleet.api;

import com.smartfleet.smartfleet.entity.User;
import com.smartfleet.smartfleet.entity.UserRole;
import com.smartfleet.smartfleet.repository.UserRepository;
import com.smartfleet.smartfleet.security.TokenStore;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Droits d'accès sur /api/vehicles, vérifiés de bout en bout : jeton, filtre
 * d'authentification, règles @PreAuthorize et format des erreurs.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class VehicleApiSecurityTest {

    @Autowired MockMvc mvc;
    @Autowired UserRepository userRepository;
    @Autowired TokenStore tokenStore;

    private String admin;
    private String manager;
    private String driver;

    private static final String VEHICLE = """
        {"code":"API-001","type":"Pelle","licensePlate":"CI-API-001",
         "name":"Pelle d'essai","initialKm":100,"fuelLevel":90}
        """;

    @BeforeEach
    void setUp() {
        admin = tokenFor(UserRole.ADMIN);
        manager = tokenFor(UserRole.GESTIONNAIRE);
        driver = tokenFor(UserRole.CONDUCTEUR);
    }

    private String tokenFor(UserRole role) {
        User user = userRepository.save(User.builder()
            .email(role.getValue() + "-" + UUID.randomUUID() + "@api.test")
            .password("unused")
            .name("Test " + role.getValue())
            .role(role)
            .enabled(true)
            .build());
        String token = UUID.randomUUID().toString();
        tokenStore.register(token, user);
        return "Bearer " + token;
    }

    private String createAs(String auth) throws Exception {
        String body = mvc.perform(post("/api/vehicles").header("Authorization", auth)
                .contentType(MediaType.APPLICATION_JSON).content(VEHICLE))
            .andExpect(status().isCreated())
            .andReturn().getResponse().getContentAsString();
        return com.jayway.jsonpath.JsonPath.read(body, "$.id");
    }

    @Test
    @DisplayName("Sans jeton : 401, pour que le client ramène à la connexion")
    void anonyme() throws Exception {
        mvc.perform(get("/api/vehicles")).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Le conducteur lit la flotte mais ne la modifie pas")
    void conducteur() throws Exception {
        String id = createAs(manager);

        mvc.perform(get("/api/vehicles").header("Authorization", driver))
            .andExpect(status().isOk());
        mvc.perform(put("/api/vehicles/" + id).header("Authorization", driver)
                .contentType(MediaType.APPLICATION_JSON).content(VEHICLE))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(post("/api/vehicles/" + id + "/archive").header("Authorization", driver))
            .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Le gestionnaire modifie et retire, mais ne supprime pas")
    void gestionnaire() throws Exception {
        String id = createAs(manager);

        mvc.perform(put("/api/vehicles/" + id).header("Authorization", manager)
                .contentType(MediaType.APPLICATION_JSON)
                .content(VEHICLE.replace("Pelle d'essai", "Pelle renommée")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Pelle renommée"));
        mvc.perform(delete("/api/vehicles/" + id).header("Authorization", manager))
            .andExpect(status().isForbidden());
        mvc.perform(post("/api/vehicles/" + id + "/archive").header("Authorization", manager)
                .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"Réforme\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.archived").value(true));
    }

    @Test
    @DisplayName("L'administrateur supprime une fiche sans historique")
    void administrateur() throws Exception {
        String id = createAs(admin);

        mvc.perform(delete("/api/vehicles/" + id).header("Authorization", admin))
            .andExpect(status().isNoContent());
        mvc.perform(get("/api/vehicles/" + id).header("Authorization", admin))
            .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Une valeur hors énumération renvoie 400, pas 500")
    void corpsIllisible() throws Exception {
        mvc.perform(post("/api/vehicles").header("Authorization", manager)
                .contentType(MediaType.APPLICATION_JSON)
                .content(VEHICLE.replace("\"fuelLevel\":90", "\"fuelLevel\":90,\"ownership\":\"LOUE\"")))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("MALFORMED_REQUEST"));
    }

    @Test
    @DisplayName("Une saisie invalide renvoie 400 avec le champ en cause")
    void validation() throws Exception {
        mvc.perform(post("/api/vehicles").header("Authorization", manager)
                .contentType(MediaType.APPLICATION_JSON)
                .content(VEHICLE.replace("\"fuelLevel\":90", "\"fuelLevel\":150")))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
            .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("fuelLevel")));
    }
}
