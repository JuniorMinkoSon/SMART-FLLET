package com.smartfleet.smartfleet.api;

import com.smartfleet.smartfleet.entity.AuditEvent;
import com.smartfleet.smartfleet.entity.AuditEventType;
import com.smartfleet.smartfleet.repository.AuditEventRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Les échecs de connexion arrivent au journal.
 *
 * <p>Sans transaction de test : c'est l'enregistrement réel qui est vérifié.
 * Le refus annulait la transaction de la connexion, et l'échec inscrit au
 * journal disparaissait avec elle.
 */
@SpringBootTest
@AutoConfigureMockMvc
class LoginAuditTest {

    @Autowired MockMvc mvc;
    @Autowired AuditEventRepository auditRepository;

    @Test
    @DisplayName("un échec de connexion est inscrit au journal")
    void failedLoginIsKept() throws Exception {
        String email = "inconnu-" + UUID.randomUUID() + "@journal.test";
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"mauvais-mdp\"}"))
            .andExpect(status().isUnauthorized());

        List<AuditEvent> kept = auditRepository.findAll().stream()
            .filter(e -> e.getEventType() == AuditEventType.LOGIN_FAILED)
            .filter(e -> e.getDetails() != null && e.getDetails().contains(email))
            .toList();
        try {
            assertThat(kept).hasSize(1);
        } finally {
            auditRepository.deleteAll(kept);
        }
    }
}
