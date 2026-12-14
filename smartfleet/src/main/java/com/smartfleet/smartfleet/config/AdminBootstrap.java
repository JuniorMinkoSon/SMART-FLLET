package com.smartfleet.smartfleet.config;

import com.smartfleet.smartfleet.entity.User;
import com.smartfleet.smartfleet.entity.UserRole;
import com.smartfleet.smartfleet.repository.UserRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Premier administrateur d'une base en service.
 *
 * <p>Sans jeu d'essai, une base neuve n'avait aucun compte, donc aucun moyen de
 * se connecter : c'est pourquoi le jeu d'essai, et ses mots de passe publics,
 * restait actif en ligne. Ici, l'administrateur est créé à partir de
 * {@code ADMIN_EMAIL} et {@code ADMIN_PASSWORD}, renseignés dans
 * l'hébergeur et jamais dans le dépôt.
 *
 * <p>Rien n'est fait si un administrateur actif existe déjà : les variables
 * peuvent rester en place sans recréer ni modifier de compte à chaque
 * démarrage. Passe après le jeu d'essai, qui a déjà son administrateur.
 */
@Slf4j
@Component
@Order(20)
public class AdminBootstrap implements CommandLineRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final String email;
    private final String password;

    public AdminBootstrap(UserRepository userRepository, PasswordEncoder passwordEncoder,
                          @Value("${app.admin.email:}") String email,
                          @Value("${app.admin.password:}") String password) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.email = email == null ? "" : email.trim();
        this.password = password == null ? "" : password;
    }

    @Override
    public void run(String... args) {
        if (userRepository.existsByRoleAndEnabledTrue(UserRole.ADMIN)) {
            return;
        }
        if (email.isEmpty() || password.isEmpty()) {
            log.warn("Aucun administrateur actif. Renseignez ADMIN_EMAIL et ADMIN_PASSWORD "
                + "puis redémarrez : le compte sera créé au démarrage.");
            return;
        }
        if (password.length() < 8) {
            log.error("ADMIN_PASSWORD fait moins de 8 caractères : administrateur non créé.");
            return;
        }
        if (userRepository.findByEmail(email).isPresent()) {
            log.error("ADMIN_EMAIL ({}) appartient déjà à un compte qui n'est pas un administrateur "
                + "actif : administrateur non créé.", email);
            return;
        }
        userRepository.save(User.builder()
            .email(email)
            .password(passwordEncoder.encode(password))
            .name("Administrateur")
            .role(UserRole.ADMIN)
            .enabled(true)
            .build());
        log.info("Administrateur {} créé à partir de ADMIN_EMAIL.", email);
    }
}
