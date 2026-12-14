package com.smartfleet.smartfleet.security;

import com.smartfleet.smartfleet.exception.BusinessException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LoginAttemptGuardTest {

    private Instant now = Instant.parse("2026-12-14T08:00:00Z");
    private final LoginAttemptGuard guard = new LoginAttemptGuard();

    private void at(Duration elapsed) {
        guard.setClock(Clock.fixed(now.plus(elapsed), ZoneOffset.UTC));
    }

    @Test
    @DisplayName("5 échecs suspendent l'adresse 15 minutes, sans tenir compte de la casse")
    void locksThenReleases() {
        at(Duration.ZERO);
        for (int i = 0; i < 5; i++) guard.recordFailure("Awa@Exemple.ci");

        at(Duration.ofMinutes(14));
        assertThatThrownBy(() -> guard.checkAllowed("awa@exemple.ci"))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("1 min")
            .hasFieldOrPropertyWithValue("httpStatus", 429);

        at(Duration.ofMinutes(16));
        assertThatCode(() -> guard.checkAllowed("awa@exemple.ci")).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("des échecs espacés de plus de 15 minutes ne s'additionnent pas")
    void windowResets() {
        at(Duration.ZERO);
        for (int i = 0; i < 4; i++) guard.recordFailure("jean@exemple.ci");
        at(Duration.ofMinutes(20));
        guard.recordFailure("jean@exemple.ci");
        assertThatCode(() -> guard.checkAllowed("jean@exemple.ci")).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("une connexion réussie remet le compteur à zéro")
    void successResets() {
        at(Duration.ZERO);
        for (int i = 0; i < 4; i++) guard.recordFailure("bamba@exemple.ci");
        guard.recordSuccess("bamba@exemple.ci");
        guard.recordFailure("bamba@exemple.ci");
        assertThatCode(() -> guard.checkAllowed("bamba@exemple.ci")).doesNotThrowAnyException();
    }
}
