package com.smartfleet.smartfleet.security;

import com.smartfleet.smartfleet.exception.BusinessException;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Freine les essais de mots de passe en série.
 *
 * <p>L'écran de connexion répondait sans limite : un script pouvait essayer
 * des milliers de mots de passe sur un compte. Après {@value #MAX_FAILURES}
 * échecs en {@value #WINDOW_MINUTES} minutes pour une même adresse, la
 * connexion à cette adresse est suspendue {@value #WINDOW_MINUTES} minutes,
 * y compris avec le bon mot de passe. Une connexion réussie remet le compteur
 * à zéro.
 *
 * <p>Le compteur porte sur l'adresse saisie, qu'elle existe ou non : la réponse
 * ne révèle donc pas quels comptes existent. Il est tenu en mémoire et repart
 * de zéro au redémarrage, ce qui suffit à rendre un essai en série inutile.
 */
@Component
public class LoginAttemptGuard {

    static final int MAX_FAILURES = 5;
    static final int WINDOW_MINUTES = 15;
    private static final Duration WINDOW = Duration.ofMinutes(WINDOW_MINUTES);
    /** Au-delà, les entrées anciennes sont purgées pour borner la mémoire. */
    private static final int PURGE_THRESHOLD = 10_000;

    private record Attempts(int failures, Instant firstFailure, Instant lockedUntil) { }

    private final Map<String, Attempts> attempts = new ConcurrentHashMap<>();
    private Clock clock = Clock.systemUTC();

    void setClock(Clock clock) {
        this.clock = clock;
    }

    /** Refuse la tentative si l'adresse est suspendue. */
    public void checkAllowed(String email) {
        Attempts a = attempts.get(key(email));
        Instant now = clock.instant();
        if (a != null && a.lockedUntil() != null && now.isBefore(a.lockedUntil())) {
            long minutes = Math.max(1, (Duration.between(now, a.lockedUntil()).toSeconds() + 59) / 60);
            throw new BusinessException("TOO_MANY_ATTEMPTS",
                "Trop de tentatives de connexion. Réessayez dans " + minutes + " min.", 429);
        }
    }

    public void recordFailure(String email) {
        Instant now = clock.instant();
        if (attempts.size() > PURGE_THRESHOLD) {
            attempts.values().removeIf(a -> isStale(a, now));
        }
        attempts.compute(key(email), (k, a) -> {
            if (a == null || isStale(a, now)) {
                return new Attempts(1, now, null);
            }
            int failures = a.failures() + 1;
            Instant lockedUntil = failures >= MAX_FAILURES ? now.plus(WINDOW) : null;
            return new Attempts(failures, a.firstFailure(), lockedUntil);
        });
    }

    public void recordSuccess(String email) {
        attempts.remove(key(email));
    }

    /** Fenêtre écoulée et aucune suspension en cours. */
    private static boolean isStale(Attempts a, Instant now) {
        boolean locked = a.lockedUntil() != null && now.isBefore(a.lockedUntil());
        return !locked && now.isAfter(a.firstFailure().plus(WINDOW));
    }

    private static String key(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }
}
