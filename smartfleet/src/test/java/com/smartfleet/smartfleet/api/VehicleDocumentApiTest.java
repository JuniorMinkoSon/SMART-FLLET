package com.smartfleet.smartfleet.api;

import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.repository.UserRepository;
import com.smartfleet.smartfleet.repository.VehicleDocumentFileRepository;
import com.smartfleet.smartfleet.repository.VehicleRepository;
import com.smartfleet.smartfleet.security.TokenStore;
import com.jayway.jsonpath.JsonPath;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Documents des engins (CDC §6) : saisie, fichier joint, échéance, droits, journal. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class VehicleDocumentApiTest {

    private static final byte[] PDF = "%PDF-1.4 contenu".getBytes(StandardCharsets.US_ASCII);

    @Autowired MockMvc mvc;
    @Autowired TokenStore tokenStore;
    @Autowired UserRepository userRepository;
    @Autowired VehicleRepository vehicleRepository;
    @Autowired VehicleDocumentFileRepository fileRepository;
    @Autowired EntityManager em;

    private String admin;
    private String manager;
    private Vehicle vehicle;

    @BeforeEach
    void setUp() {
        admin = token(UserRole.ADMIN);
        manager = token(UserRole.GESTIONNAIRE);
        String tag = UUID.randomUUID().toString().substring(0, 8);
        vehicle = vehicleRepository.save(Vehicle.builder().code("DOC-" + tag).type("Camion")
            .licensePlate("CI-" + tag).status(VehicleStatus.DISPONIBLE)
            .initialKm(0).currentKm(0).engineHours(0).fuelLevel(90).build());
    }

    private String token(UserRole role) {
        User user = userRepository.save(User.builder().email(UUID.randomUUID() + "@doc.test")
            .password("unused").name("Compte " + role).role(role).enabled(true).build());
        String token = UUID.randomUUID().toString();
        tokenStore.register(token, user);
        return "Bearer " + token;
    }

    /** @param fields paires nom, valeur */
    private ResultActions add(String who, MockMultipartFile file, String... fields) throws Exception {
        MockMultipartHttpServletRequestBuilder req = multipart("/api/vehicle-documents");
        if (file != null) req.file(file);
        req.param("vehicleId", vehicle.getId());
        for (int i = 0; i < fields.length; i += 2) req.param(fields[i], fields[i + 1]);
        return mvc.perform(req.header("Authorization", who));
    }

    private static MockMultipartFile file(String name, byte[] content) {
        return new MockMultipartFile("file", name, "application/octet-stream", content);
    }

    private ResultActions list() throws Exception {
        return mvc.perform(get("/api/vehicle-documents").param("vehicleId", vehicle.getId())
            .header("Authorization", manager));
    }

    private static String idOf(ResultActions created) throws Exception {
        return JsonPath.read(created.andReturn().getResponse().getContentAsString(), "$.id");
    }

    @Test
    @DisplayName("Ajouter une assurance avec son PDF, puis le retélécharger à l'identique")
    void ajoutEtTelechargement() throws Exception {
        String id = idOf(add(manager, file("C:\\scan\\Assurance été.PDF", PDF), "type", "ASSURANCE",
            "reference", " POL-77 ", "issuer", "NSIA", "expiryDate", LocalDate.now().plusYears(1).toString())
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.title").value("Assurance"))
            .andExpect(jsonPath("$.reference").value("POL-77"))
            .andExpect(jsonPath("$.status").value("VALIDE"))
            .andExpect(jsonPath("$.fileName").value("Assurance été.pdf")));
        em.flush();
        em.clear();
        mvc.perform(get("/api/vehicle-documents/" + id + "/file").header("Authorization", token(UserRole.DG)))
            .andExpect(status().isOk())
            .andExpect(content().contentType("application/pdf"))
            .andExpect(header().string("Content-Disposition", startsWith("attachment")))
            .andExpect(content().bytes(PDF));
        mvc.perform(get("/api/audit/me").header("Authorization", manager))
            .andExpect(jsonPath("$[*].eventType", hasItem("DOCUMENT_ADDED")));
    }

    @Test
    @DisplayName("Le type du fichier est vérifié sur son contenu, pas sur son nom")
    void fichierRefuse() throws Exception {
        String expiry = LocalDate.now().plusYears(1).toString();
        add(manager, file("assurance.pdf", "<html><script>".getBytes()), "type", "ASSURANCE", "expiryDate", expiry)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("FILE_TYPE_NOT_ALLOWED"));
        add(manager, file("gros.pdf", Arrays.copyOf(PDF, 5 * 1024 * 1024 + 1)), "type", "ASSURANCE", "expiryDate", expiry)
            .andExpect(status().is(413))
            .andExpect(jsonPath("$.code").value("FILE_TOO_LARGE"));
        list().andExpect(jsonPath("$", hasSize(0)));
        add(manager, file("max.pdf", Arrays.copyOf(PDF, 5 * 1024 * 1024)), "type", "ASSURANCE", "expiryDate", expiry)
            .andExpect(status().isCreated());
        em.flush();
    }

    @Test
    @DisplayName("Saisies incomplètes ou incohérentes refusées")
    void saisiesRefusees() throws Exception {
        add(manager, null, "type", "VISITE_TECHNIQUE").andExpect(jsonPath("$.code").value("EXPIRY_REQUIRED"));
        add(manager, null, "type", "AUTRE", "label", " ").andExpect(jsonPath("$.code").value("LABEL_REQUIRED"));
        add(manager, null, "type", "ASSURANCE", "issueDate", "2027-02-01", "expiryDate", "2027-01-01")
            .andExpect(jsonPath("$.code").value("INVALID_PERIOD"));
        add(manager, null).andExpect(status().isBadRequest());
        add(manager, null, "type", "PASSEPORT").andExpect(status().isBadRequest());
        add(manager, null, "type", "CARTE_GRISE").andExpect(status().isCreated());
    }

    @Test
    @DisplayName("Seuls l'administrateur et le chef de projet ajoutent un document")
    void droits() throws Exception {
        add(token(UserRole.DG), null, "type", "CARTE_GRISE").andExpect(status().isForbidden());
        add(token(UserRole.CONDUCTEUR), null, "type", "CARTE_GRISE").andExpect(status().isForbidden());
        add(admin, null, "type", "CARTE_GRISE").andExpect(status().isCreated());
    }

    @Test
    @DisplayName("Un renouvellement remplace l'ancien document ; le supprimer rend l'ancien à nouveau courant")
    void renouvellement() throws Exception {
        add(manager, null, "type", "ASSURANCE", "expiryDate", LocalDate.now().minusDays(1).toString())
            .andExpect(jsonPath("$.status").value("EXPIRE"));
        String next = idOf(add(manager, file("a.pdf", PDF), "type", "ASSURANCE",
            "expiryDate", LocalDate.now().plusDays(10).toString())
            .andExpect(jsonPath("$.status").value("EXPIRE_BIENTOT")));
        list().andExpect(jsonPath("$[*].status", contains("EXPIRE_BIENTOT", "REMPLACE")));

        mvc.perform(delete("/api/vehicle-documents/" + next).header("Authorization", manager))
            .andExpect(status().isNoContent());
        em.flush();
        em.clear();
        assertThat(fileRepository.existsById(next)).isFalse();
        list().andExpect(jsonPath("$[*].status", contains("EXPIRE")));
    }

    @Test
    @DisplayName("Un engin qui a des documents se retire du parc, il ne se supprime pas")
    void suppressionEngin() throws Exception {
        add(manager, null, "type", "CARTE_GRISE").andExpect(status().isCreated());
        mvc.perform(delete("/api/vehicles/" + vehicle.getId()).header("Authorization", admin))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.message", containsString("1 document")));
    }
}
