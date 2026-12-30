package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.entity.User;
import com.smartfleet.smartfleet.entity.UserRole;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.config.DemoAccounts;
import com.smartfleet.smartfleet.repository.UserRepository;
import com.smartfleet.smartfleet.security.TokenStore;
import org.springframework.dao.DataIntegrityViolationException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Transactional
public class UserService {
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final TokenStore tokenStore;
    private final DemoAccounts demoAccounts;

    public User createUser(String email, String password, String name, String role) {
        UserRole userRole = parseAccountRole(role);
        if (userRepository.findByEmail(email).isPresent()) {
            throw new BusinessException("USER_EMAIL_EXISTS", "Email déjà utilisé", 409);
        }

        User user = User.builder()
            .email(email)
            .password(passwordEncoder.encode(password))
            .name(name)
            .role(userRole)
            .enabled(true)
            .build();

        return userRepository.save(user);
    }

    public Optional<User> getUserById(String id) {
        return userRepository.findById(id);
    }

    public List<User> getAllUsers() {
        return userRepository.findAll();
    }

    /**
     * Rôle d'un compte créé par l'administrateur.
     *
     * <p>Un rôle inconnu faisait échouer {@code UserRole.valueOf} en erreur 500.
     * Un opérateur n'est pas créé ici : son compte n'aurait pas de fiche
     * (habilitations, téléphone), et il ne pourrait recevoir aucune mission ni
     * voir son écran terrain. Il passe par l'écran Opérateurs, qui crée les deux.
     */
    static UserRole parseAccountRole(String role) {
        UserRole parsed;
        try {
            parsed = UserRole.valueOf(role == null ? "" : role.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new BusinessException("INVALID_ROLE",
                "Rôle inconnu : " + role + ". Rôles possibles : ADMIN, GESTIONNAIRE, DG.", 400);
        }
        if (parsed == UserRole.CONDUCTEUR) {
            throw new BusinessException("OPERATOR_NEEDS_DRIVER_SHEET",
                "Un opérateur se crée depuis l'écran Opérateurs, qui crée aussi sa fiche "
                    + "et ses habilitations.", 400);
        }
        return parsed;
    }

    /**
     * Active ou désactive un compte.
     *
     * <p>Un compte désactivé ne peut plus se connecter et ses sessions ouvertes
     * sont fermées sur-le-champ. Ses missions, contrôles et dépenses restent :
     * c'est la façon de retirer l'accès à quelqu'un qui a un historique.
     */
    public User setEnabled(String actorId, String id, boolean enabled) {
        User user = existing(id);
        if (!enabled) {
            refuseOwnAccount(actorId, id, "désactiver votre propre compte");
            refuseLastAdmin(user, "le désactiver");
        }
        user.setEnabled(enabled);
        User saved = userRepository.save(user);
        if (!enabled) {
            tokenStore.revokeAll(id);
        }
        return saved;
    }

    /**
     * Nouveau mot de passe fixé par l'administrateur (oubli, départ, compte de
     * démonstration). Les sessions du compte sont fermées : la personne se
     * reconnecte avec le mot de passe qu'on lui a communiqué.
     */
    public User resetPassword(String actorId, String id, String password) {
        User user = existing(id);
        refuseOwnAccount(actorId, id,
            "réinitialiser votre propre mot de passe ici : utilisez « Mon mot de passe »");
        user.setPassword(passwordEncoder.encode(password));
        User saved = userRepository.save(user);
        tokenStore.revokeAll(id);
        demoAccounts.passwordChanged(id);
        return saved;
    }

    /**
     * Suppression d'un compte.
     *
     * <p>Refusée pour son propre compte et pour le dernier administrateur
     * actif : l'API laissait supprimer l'un et l'autre, et la plateforme
     * pouvait se retrouver sans personne pour gérer les comptes. Refusée
     * aussi pour un compte qui a un historique (missions, pleins, contrôles,
     * dépenses) : la base le refusait et l'API répondait 500. Un tel compte se
     * désactive.
     */
    public void deleteUser(String actorId, String id) {
        User user = existing(id);
        refuseOwnAccount(actorId, id, "supprimer votre propre compte");
        refuseLastAdmin(user, "le supprimer");
        tokenStore.revokeAll(id);
        try {
            userRepository.delete(user);
            userRepository.flush();
        } catch (DataIntegrityViolationException e) {
            throw new BusinessException("USER_HAS_HISTORY",
                "Ce compte a un historique (missions, pleins, contrôles ou dépenses) : "
                    + "désactivez-le plutôt que de le supprimer.", 409);
        }
        demoAccounts.passwordChanged(id);
    }

    private User existing(String id) {
        return userRepository.findById(id)
            .orElseThrow(() -> new BusinessException("USER_NOT_FOUND", "Utilisateur non trouvé", 404));
    }

    private static void refuseOwnAccount(String actorId, String id, String action) {
        if (id.equals(actorId)) {
            throw new BusinessException("OWN_ACCOUNT", "Vous ne pouvez pas " + action + ".", 409);
        }
    }

    private void refuseLastAdmin(User user, String action) {
        if (user.getRole() == UserRole.ADMIN && Boolean.TRUE.equals(user.getEnabled())
            && userRepository.countByRoleAndEnabledTrue(UserRole.ADMIN) <= 1) {
            throw new BusinessException("LAST_ADMIN",
                "C'est le dernier administrateur actif : créez-en un autre avant de " + action + ".",
                409);
        }
    }
}
