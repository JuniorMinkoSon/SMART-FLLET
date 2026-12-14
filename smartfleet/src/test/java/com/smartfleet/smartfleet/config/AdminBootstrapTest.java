package com.smartfleet.smartfleet.config;

import com.smartfleet.smartfleet.entity.User;
import com.smartfleet.smartfleet.entity.UserRole;
import com.smartfleet.smartfleet.repository.UserRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Premier administrateur d'une base en service, créé depuis l'environnement. */
class AdminBootstrapTest {

    private final UserRepository users = mock(UserRepository.class);
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(4);

    private AdminBootstrap bootstrap(String email, String password) {
        return new AdminBootstrap(users, encoder, email, password);
    }

    @Test
    @DisplayName("crée l'administrateur quand il n'y en a aucun d'actif")
    void createsAdmin() {
        when(users.existsByRoleAndEnabledTrue(UserRole.ADMIN)).thenReturn(false);
        when(users.findByEmail("chef@genie-select.ci")).thenReturn(Optional.empty());

        bootstrap(" chef@genie-select.ci ", "secret-de-12").run();

        ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
        verify(users).save(saved.capture());
        assertThat(saved.getValue().getEmail()).isEqualTo("chef@genie-select.ci");
        assertThat(saved.getValue().getRole()).isEqualTo(UserRole.ADMIN);
        assertThat(saved.getValue().getEnabled()).isTrue();
        assertThat(encoder.matches("secret-de-12", saved.getValue().getPassword())).isTrue();
    }

    @Test
    @DisplayName("ne touche à rien si un administrateur actif existe")
    void keepsExistingAdmin() {
        when(users.existsByRoleAndEnabledTrue(UserRole.ADMIN)).thenReturn(true);
        bootstrap("chef@genie-select.ci", "secret-de-12").run();
        verify(users, never()).save(any());
    }

    @Test
    @DisplayName("ne crée rien sans variables, avec un mot de passe court ou une adresse déjà prise")
    void refusesIncompleteSettings() {
        when(users.existsByRoleAndEnabledTrue(UserRole.ADMIN)).thenReturn(false);
        when(users.findByEmail("pris@genie-select.ci")).thenReturn(Optional.of(new User()));

        bootstrap("", "").run();
        bootstrap("chef@genie-select.ci", "court").run();
        bootstrap("pris@genie-select.ci", "secret-de-12").run();

        verify(users, never()).save(any());
    }
}
