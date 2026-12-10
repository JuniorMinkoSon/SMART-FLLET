package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.entity.User;
import com.smartfleet.smartfleet.entity.UserRole;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.UserRepository;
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
     * voir son écran terrain. Il passe par l'écran Conducteurs, qui crée les deux.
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
                "Un opérateur se crée depuis l'écran Conducteurs, qui crée aussi sa fiche "
                    + "et ses habilitations.", 400);
        }
        return parsed;
    }

    public void deleteUser(String id) {
        userRepository.deleteById(id);
    }
}
