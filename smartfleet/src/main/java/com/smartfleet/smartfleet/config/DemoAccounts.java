package com.smartfleet.smartfleet.config;

import com.smartfleet.smartfleet.entity.User;
import com.smartfleet.smartfleet.repository.UserRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Comptes du jeu d'essai, dont les mots de passe sont publics (dépôt, README).
 *
 * <p>Au démarrage, repère les comptes qui ont encore ce mot de passe :
 * l'écran Utilisateurs les signale, et le journal les nomme quand le jeu
 * d'essai est coupé (base en service). Une base créée avec le jeu d'essai,
 * comme la base en ligne, les garde tant que personne ne les a changés.
 */
@Slf4j
@Component
public class DemoAccounts {

    /** Adresse et mot de passe de chaque compte créé par {@link DataSeeder}. */
    public static final Map<String, String> PASSWORDS;
    static {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("admin@smartfleet.com", "admin123");
        m.put("gestion@smartfleet.com", "gestion123");
        m.put("dg@smartfleet.com", "direction123");
        m.put("conducteur@smartfleet.com", "conduct123");
        m.put("jean@smartfleet.com", "jean123");
        m.put("awa@smartfleet.com", "awa123");
        m.put("bamba@smartfleet.com", "bamba123");
        m.put("fatou@smartfleet.com", "fatou123");
        PASSWORDS = java.util.Collections.unmodifiableMap(m);
    }

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final boolean seedEnabled;
    private final Set<String> exposed = ConcurrentHashMap.newKeySet();

    public DemoAccounts(UserRepository userRepository, PasswordEncoder passwordEncoder,
                        @Value("${app.seed.enabled:true}") boolean seedEnabled) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.seedEnabled = seedEnabled;
    }

    public static String password(String email) {
        return PASSWORDS.get(email);
    }

    @EventListener(ApplicationReadyEvent.class)
    public void scan() {
        exposed.clear();
        List<String> open = new java.util.ArrayList<>();
        PASSWORDS.forEach((email, password) -> userRepository.findByEmail(email)
            .filter(u -> passwordEncoder.matches(password, u.getPassword()))
            .ifPresent(u -> {
                exposed.add(u.getId());
                if (Boolean.TRUE.equals(u.getEnabled())) {
                    open.add(email);
                }
            }));
        if (open.isEmpty()) {
            return;
        }
        if (seedEnabled) {
            log.info("Jeu d'essai actif : {} compte(s) de démonstration avec leur mot de passe public.",
                open.size());
        } else {
            log.warn("Comptes encore ouverts avec le mot de passe public du jeu d'essai : {}. "
                + "Changez leur mot de passe ou désactivez-les depuis l'écran Utilisateurs.",
                String.join(", ", open));
        }
    }

    /** Le compte a-t-il encore le mot de passe public du jeu d'essai ? */
    public boolean hasPublicPassword(User user) {
        return user != null && exposed.contains(user.getId());
    }

    /** À appeler quand le mot de passe du compte change. */
    public void passwordChanged(String userId) {
        exposed.remove(userId);
    }
}
