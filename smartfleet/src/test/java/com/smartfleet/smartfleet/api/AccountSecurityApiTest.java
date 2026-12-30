package com.smartfleet.smartfleet.api;

import com.jayway.jsonpath.JsonPath;
import com.smartfleet.smartfleet.entity.AuditEventType;
import com.smartfleet.smartfleet.entity.Expense;
import com.smartfleet.smartfleet.entity.ExpenseCategory;
import com.smartfleet.smartfleet.entity.User;
import com.smartfleet.smartfleet.entity.UserRole;
import com.smartfleet.smartfleet.entity.UserSession;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.AuditEventRepository;
import com.smartfleet.smartfleet.repository.ExpenseRepository;
import com.smartfleet.smartfleet.repository.UserRepository;
import com.smartfleet.smartfleet.repository.UserSessionRepository;
import com.smartfleet.smartfleet.repository.VehicleRepository;
import com.smartfleet.smartfleet.service.UserService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Comptes et sessions (module 9) : sessions en base qui expirent et se
 * ferment, connexion freinée après des échecs répétés, comptes désactivés,
 * mots de passe changés ou réinitialisés, suppression protégée, inscription
 * fermée par défaut.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class AccountSecurityApiTest {

    private static final String PASSWORD = "motdepasse-1";

    @Autowired MockMvc mvc;
    @Autowired UserRepository userRepository;
    @Autowired UserSessionRepository sessionRepository;
    @Autowired AuditEventRepository auditRepository;
    @Autowired ExpenseRepository expenseRepository;
    @Autowired VehicleRepository vehicleRepository;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired UserService userService;
    @Autowired EntityManager entityManager;

    /**
     * Écrit ce qui précède et vide le contexte : chaque requête réelle a le
     * sien, et n'a pas en mémoire les sessions ou dépenses créées avant elle.
     */
    private void newRequestContext() {
        entityManager.flush();
        entityManager.clear();
    }

    private User account(UserRole role) {
        return userRepository.save(User.builder()
            .email(role.name().toLowerCase() + "-" + UUID.randomUUID() + "@comptes.test")
            .password(passwordEncoder.encode(PASSWORD))
            .name("Compte " + role).role(role).enabled(true).build());
    }

    private ResultActions login(String email, String password) throws Exception {
        return mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}"));
    }

    private String token(User user) throws Exception {
        String body = login(user.getEmail(), PASSWORD).andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.token");
    }

    private ResultActions me(String token) throws Exception {
        return mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + token));
    }

    private ResultActions putJson(String path, String token, String body) throws Exception {
        return mvc.perform(put(path).header("Authorization", "Bearer " + token)
            .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private static String sha256(String value) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
            .digest(value.getBytes(StandardCharsets.UTF_8)));
    }

    @Nested
    @DisplayName("Sessions")
    class Sessions {

        @Test
        @DisplayName("sont gardées en base sous forme d'empreinte, pour 12 heures")
        void storedHashed() throws Exception {
            User user = account(UserRole.GESTIONNAIRE);
            String token = token(user);

            assertThat(sessionRepository.findById(token)).isEmpty();
            UserSession session = sessionRepository.findById(sha256(token)).orElseThrow();
            assertThat(session.getExpiresAt())
                .isBetween(LocalDateTime.now().plusHours(11), LocalDateTime.now().plusHours(13));
            me(token).andExpect(status().isOk()).andExpect(jsonPath("$.email").value(user.getEmail()));
        }

        @Test
        @DisplayName("expirée, ne donne plus accès")
        void expired() throws Exception {
            User user = account(UserRole.DG);
            sessionRepository.save(new UserSession(sha256("jeton-expire"), user,
                LocalDateTime.now().minusHours(13), LocalDateTime.now().minusHours(1)));

            me("jeton-expire").andExpect(status().isUnauthorized());
        }

        @Test
        @DisplayName("se ferme à la déconnexion")
        void logout() throws Exception {
            String token = token(account(UserRole.DG));
            mvc.perform(post("/api/auth/logout").header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());
            me(token).andExpect(status().isUnauthorized());
        }

        @Test
        @DisplayName("d'un compte désactivé ne donne plus accès, même ouverte avant")
        void disabledAccount() throws Exception {
            User user = account(UserRole.GESTIONNAIRE);
            String token = token(user);
            user.setEnabled(false);
            userRepository.save(user);

            me(token).andExpect(status().isUnauthorized());
        }
    }

    @Nested
    @DisplayName("Connexion")
    class Login {

        @Test
        @DisplayName("est suspendue après 5 échecs, même avec le bon mot de passe")
        void throttled() throws Exception {
            User user = account(UserRole.GESTIONNAIRE);
            for (int i = 0; i < 5; i++) {
                login(user.getEmail(), "mauvais-mdp").andExpect(status().isUnauthorized());
            }
            login(user.getEmail(), PASSWORD).andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("TOO_MANY_ATTEMPTS"));
        }

        @Test
        @DisplayName("répond pareil pour une adresse inconnue : aucun compte n'est révélé")
        void unknownAddressThrottledAlike() throws Exception {
            String email = "inconnu-" + UUID.randomUUID() + "@comptes.test";
            for (int i = 0; i < 5; i++) {
                login(email, "mauvais-mdp").andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
            }
            login(email, "mauvais-mdp").andExpect(status().isTooManyRequests());
        }

        @Test
        @DisplayName("d'un compte désactivé : refus ordinaire tant que le mot de passe est faux")
        void disabledRevealedOnlyWithRightPassword() throws Exception {
            User user = account(UserRole.DG);
            user.setEnabled(false);
            userRepository.save(user);

            login(user.getEmail(), "mauvais-mdp").andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
            login(user.getEmail(), PASSWORD).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("USER_DISABLED"));
        }

        @Test
        @DisplayName("avec un mot de passe de plus de 72 octets : refus, pas d'erreur 500")
        void overlongPassword() throws Exception {
            User user = account(UserRole.DG);
            login(user.getEmail(), "x".repeat(200)).andExpect(status().isUnauthorized());
        }
    }

    @Nested
    @DisplayName("Inscription")
    class Registration {

        @Test
        @DisplayName("est fermée par défaut, et l'écran de connexion le sait")
        void closedByDefault() throws Exception {
            mvc.perform(get("/api/auth/options")).andExpect(status().isOk())
                .andExpect(jsonPath("$.registrationOpen").value(false))
                .andExpect(jsonPath("$.demo").value(true));
            mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                    .content("{\"name\":\"Visiteur\",\"email\":\"visiteur-" + UUID.randomUUID()
                        + "@comptes.test\",\"password\":\"motdepasse\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("REGISTRATION_CLOSED"));
        }
    }

    @Nested
    @DisplayName("Mon mot de passe")
    class OwnPassword {

        @Test
        @DisplayName("se change avec l'actuel ; les autres sessions se ferment, pas celle-ci")
        void change() throws Exception {
            User user = account(UserRole.CONDUCTEUR);
            String here = token(user);
            String elsewhere = token(user);

            putJson("/api/auth/password", here,
                "{\"currentPassword\":\"faux-mdp-1\",\"newPassword\":\"nouveau-mdp\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("WRONG_PASSWORD"));
            putJson("/api/auth/password", here,
                "{\"currentPassword\":\"" + PASSWORD + "\",\"newPassword\":\"" + PASSWORD + "\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("SAME_PASSWORD"));
            putJson("/api/auth/password", here,
                "{\"currentPassword\":\"" + PASSWORD + "\",\"newPassword\":\"nouveau-mdp\"}")
                .andExpect(status().isNoContent());

            me(here).andExpect(status().isOk());
            me(elsewhere).andExpect(status().isUnauthorized());
            login(user.getEmail(), PASSWORD).andExpect(status().isUnauthorized());
            login(user.getEmail(), "nouveau-mdp").andExpect(status().isOk());
            assertThat(auditRepository.findByActorId(user.getId()))
                .anyMatch(e -> e.getEventType() == AuditEventType.PASSWORD_CHANGED);
        }
    }

    @Nested
    @DisplayName("Administration des comptes")
    class Administration {

        @Test
        @DisplayName("désactiver ferme les sessions et bloque la connexion ; réactiver la rouvre")
        void disableThenEnable() throws Exception {
            String admin = token(account(UserRole.ADMIN));
            User target = account(UserRole.DG);
            String targetToken = token(target);

            putJson("/api/users/" + target.getId() + "/status", admin, "{\"enabled\":false}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(false));
            me(targetToken).andExpect(status().isUnauthorized());
            login(target.getEmail(), PASSWORD).andExpect(status().isForbidden());

            putJson("/api/users/" + target.getId() + "/status", admin, "{\"enabled\":true}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(true));
            login(target.getEmail(), PASSWORD).andExpect(status().isOk());
        }

        @Test
        @DisplayName("réinitialiser fixe le mot de passe et ferme les sessions de la personne")
        void resetPassword() throws Exception {
            User adminUser = account(UserRole.ADMIN);
            String admin = token(adminUser);
            User target = account(UserRole.GESTIONNAIRE);
            String targetToken = token(target);

            putJson("/api/users/" + target.getId() + "/password", admin, "{\"password\":\"provisoire-1\"}")
                .andExpect(status().isOk());
            me(targetToken).andExpect(status().isUnauthorized());
            login(target.getEmail(), PASSWORD).andExpect(status().isUnauthorized());
            login(target.getEmail(), "provisoire-1").andExpect(status().isOk());
            assertThat(auditRepository.findByActorId(adminUser.getId()))
                .anyMatch(e -> e.getEventType() == AuditEventType.PASSWORD_RESET);
        }

        @Test
        @DisplayName("un mot de passe trop long reçoit un 400 clair, pas une erreur 500")
        void resetTooLong() throws Exception {
            String admin = token(account(UserRole.ADMIN));
            User target = account(UserRole.GESTIONNAIRE);
            // 60 caractères, mais 120 octets : au-delà de ce que BCrypt lit.
            putJson("/api/users/" + target.getId() + "/password", admin,
                "{\"password\":\"" + "é".repeat(60) + "\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("PASSWORD_TOO_LONG"));
        }

        @Test
        @DisplayName("son propre compte ne se désactive, ne se réinitialise ni ne se supprime ici")
        void ownAccount() throws Exception {
            User adminUser = account(UserRole.ADMIN);
            String admin = token(adminUser);
            String path = "/api/users/" + adminUser.getId();

            putJson(path + "/status", admin, "{\"enabled\":false}")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("OWN_ACCOUNT"));
            putJson(path + "/password", admin, "{\"password\":\"provisoire-1\"}")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("OWN_ACCOUNT"));
            mvc.perform(delete(path).header("Authorization", "Bearer " + admin))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("OWN_ACCOUNT"));
        }

        @Test
        @DisplayName("le dernier administrateur actif ne peut être ni désactivé ni supprimé")
        void lastAdmin() {
            User last = account(UserRole.ADMIN);
            userRepository.findAll().stream()
                .filter(u -> u.getRole() == UserRole.ADMIN && !u.getId().equals(last.getId()))
                .forEach(u -> {
                    u.setEnabled(false);
                    userRepository.save(u);
                });

            assertThatThrownBy(() -> userService.setEnabled("autre-acteur", last.getId(), false))
                .isInstanceOf(BusinessException.class).hasFieldOrPropertyWithValue("code", "LAST_ADMIN");
            assertThatThrownBy(() -> userService.deleteUser("autre-acteur", last.getId()))
                .isInstanceOf(BusinessException.class).hasFieldOrPropertyWithValue("code", "LAST_ADMIN");
        }

        @Test
        @DisplayName("supprimer un compte sans historique ferme ses sessions et l'efface")
        void deleteWithoutHistory() throws Exception {
            String admin = token(account(UserRole.ADMIN));
            User target = account(UserRole.DG);
            String targetToken = token(target);
            newRequestContext();

            mvc.perform(delete("/api/users/" + target.getId()).header("Authorization", "Bearer " + admin))
                .andExpect(status().isNoContent());
            assertThat(userRepository.findById(target.getId())).isEmpty();
            me(targetToken).andExpect(status().isUnauthorized());
            mvc.perform(delete("/api/users/absent").header("Authorization", "Bearer " + admin))
                .andExpect(status().isNotFound());
        }

        @Test
        @DisplayName("un compte qui a un historique se désactive : la suppression est refusée (409, pas 500)")
        void deleteWithHistory() throws Exception {
            String admin = token(account(UserRole.ADMIN));
            User target = account(UserRole.GESTIONNAIRE);
            expenseRepository.save(Expense.builder()
                .vehicle(vehicleRepository.findAll().get(0))
                .category(ExpenseCategory.PEAGE).label("Péage").amount(2500L)
                .expenseDate(LocalDate.now()).createdBy(target).build());
            newRequestContext();

            mvc.perform(delete("/api/users/" + target.getId()).header("Authorization", "Bearer " + admin))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("USER_HAS_HISTORY"));
        }

        @Test
        @DisplayName("la liste signale les comptes qui gardent le mot de passe public du jeu d'essai")
        void publicPasswordFlag() throws Exception {
            String admin = token(account(UserRole.ADMIN));
            User dg = userRepository.findByEmail("dg@smartfleet.com").orElseThrow();

            mvc.perform(get("/api/users").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.email == 'dg@smartfleet.com')].publicPassword").value(hasItem(true)));

            putJson("/api/users/" + dg.getId() + "/password", admin, "{\"password\":\"provisoire-1\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.publicPassword").value(false));
        }
    }
}
