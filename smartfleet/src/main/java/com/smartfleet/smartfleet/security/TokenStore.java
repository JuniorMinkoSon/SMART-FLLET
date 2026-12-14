package com.smartfleet.smartfleet.security;

import com.smartfleet.smartfleet.entity.User;
import com.smartfleet.smartfleet.entity.UserSession;
import com.smartfleet.smartfleet.repository.UserSessionRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;

/**
 * Sessions de connexion, conservées en base (table {@code user_sessions}).
 *
 * <p>Une session dure {@code app.session.hours} heures (12 par défaut, une
 * journée de chantier), survit aux redémarrages de l'API et se ferme quand le
 * compte est désactivé, supprimé ou change de mot de passe.
 */
@Component
public class TokenStore {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserSessionRepository sessions;
    private final long hours;

    public TokenStore(UserSessionRepository sessions,
                      @Value("${app.session.hours:12}") long hours) {
        this.sessions = sessions;
        this.hours = hours;
    }

    /** Ouvre une session pour ce compte et rend le jeton à remettre au client. */
    @Transactional
    public String issue(User user) {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        register(token, user);
        return token;
    }

    /** Enregistre une session pour un jeton donné (utilisé aussi par les tests). */
    @Transactional
    public void register(String token, User user) {
        LocalDateTime now = LocalDateTime.now();
        // Le ménage des sessions expirées se fait à chaque connexion : elles ne
        // servent plus à rien et la table resterait sinon sans limite.
        sessions.deleteExpired(now);
        sessions.save(new UserSession(hash(token), user, now, now.plusHours(hours)));
    }

    /** Compte rattaché à une session valide, s'il est encore actif. */
    @Transactional(readOnly = true)
    public Optional<User> resolveUser(String token) {
        return sessions.findValid(hash(token), LocalDateTime.now())
            .map(UserSession::getUser)
            .filter(user -> Boolean.TRUE.equals(user.getEnabled()));
    }

    @Transactional(readOnly = true)
    public Optional<String> resolveUserId(String token) {
        return resolveUser(token).map(User::getId);
    }

    @Transactional
    public void revoke(String token) {
        sessions.deleteById(hash(token));
    }

    /** Ferme toutes les sessions d'un compte. */
    @Transactional
    public void revokeAll(String userId) {
        sessions.deleteAllOf(userId);
    }

    /** Ferme les sessions d'un compte, sauf celle d'où vient la demande. */
    @Transactional
    public void revokeAllExcept(String userId, String keepToken) {
        if (keepToken == null) {
            revokeAll(userId);
        } else {
            sessions.deleteAllOfExcept(userId, hash(keepToken));
        }
    }

    static String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                .digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 indisponible", e);
        }
    }
}
