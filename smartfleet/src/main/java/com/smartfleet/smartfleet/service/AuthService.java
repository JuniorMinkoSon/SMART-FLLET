package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.dto.AuthResponse;
import com.smartfleet.smartfleet.entity.AuditEventType;
import com.smartfleet.smartfleet.entity.Driver;
import com.smartfleet.smartfleet.entity.DriverStatus;
import com.smartfleet.smartfleet.entity.User;
import com.smartfleet.smartfleet.entity.UserRole;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.DriverRepository;
import com.smartfleet.smartfleet.repository.UserRepository;
import com.smartfleet.smartfleet.config.DemoAccounts;
import com.smartfleet.smartfleet.security.LoginAttemptGuard;
import com.smartfleet.smartfleet.security.TokenStore;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional
public class AuthService {

    private final UserRepository userRepository;
    private final DriverRepository driverRepository;
    private final PasswordEncoder passwordEncoder;
    private final TokenStore tokenStore;
    private final AuditService auditService;
    private final LoginAttemptGuard loginGuard;
    private final DemoAccounts demoAccounts;

    /**
     * Inscription libre depuis l'écran de connexion.
     *
     * <p>Fermée par défaut : le CDC prévoit des comptes individuels configurés
     * pour l'entreprise (§7.2, §10), et une inscription ouverte donnait à
     * n'importe quel visiteur un compte d'opérateur, proposé ensuite sur les
     * affectations. Les opérateurs se créent depuis l'écran Opérateurs.
     * {@code REGISTRATION_ENABLED=true} la rouvre.
     */
    private final boolean registrationOpen;

    /** Jeu d'essai actif : l'écran de connexion peut proposer ses comptes. */
    private final boolean demo;

    /** Empreinte comparée quand l'adresse n'a pas de compte. */
    private final String absentAccountHash;

    public AuthService(UserRepository userRepository, DriverRepository driverRepository,
                       PasswordEncoder passwordEncoder, TokenStore tokenStore,
                       AuditService auditService, LoginAttemptGuard loginGuard,
                       DemoAccounts demoAccounts,
                       @Value("${app.registration.enabled:false}") boolean registrationOpen,
                       @Value("${app.seed.enabled:true}") boolean demo) {
        this.userRepository = userRepository;
        this.driverRepository = driverRepository;
        this.passwordEncoder = passwordEncoder;
        this.tokenStore = tokenStore;
        this.auditService = auditService;
        this.loginGuard = loginGuard;
        this.demoAccounts = demoAccounts;
        this.registrationOpen = registrationOpen;
        this.demo = demo;
        this.absentAccountHash = passwordEncoder.encode(java.util.UUID.randomUUID().toString());
    }

    public boolean isRegistrationOpen() {
        return registrationOpen;
    }

    public boolean isDemo() {
        return demo;
    }

    /**
     * Connexion.
     *
     * <p>Un refus ne doit pas annuler la transaction : sans
     * {@code noRollbackFor}, l'erreur l'annulait, et l'échec inscrit au journal
     * disparaissait avec elle.
     */
    @Transactional(noRollbackFor = BusinessException.class)
    public AuthResponse login(String email, String password) {
        loginGuard.checkAllowed(email);

        User user = userRepository.findByEmail(email).orElse(null);
        // Une adresse inconnue passe aussi par BCrypt : sans ce calcul, sa
        // réponse plus rapide révélait qu'aucun compte n'existait.
        boolean valid = passwordEncoder.matches(password,
            user == null ? absentAccountHash : user.getPassword()) && user != null;
        if (!valid) {
            loginGuard.recordFailure(email);
            // Même réponse que le compte existe ou non : ne pas révéler quelles
            // adresses ont un compte.
            auditService.log(user == null ? "ANONYMOUS" : user.getId(), AuditEventType.LOGIN_FAILED,
                "User", user == null ? null : user.getId(),
                user == null ? "Echec de connexion pour " + email : "Mot de passe incorrect");
            throw new BusinessException("INVALID_CREDENTIALS", "Identifiants incorrects", 401);
        }

        // Après le mot de passe seulement : avant, la réponse révélait qu'un
        // compte désactivé existait à cette adresse, sans rien savoir de plus.
        if (!Boolean.TRUE.equals(user.getEnabled())) {
            throw new BusinessException("USER_DISABLED",
                "Compte désactivé. Adressez-vous à votre administrateur.", 403);
        }

        loginGuard.recordSuccess(email);
        String token = tokenStore.issue(user);
        auditService.log(user.getId(), AuditEventType.LOGIN_SUCCESS, "User", user.getId(),
            "Connexion reussie");

        return new AuthResponse(user.getId(), user.getEmail(), user.getName(), user.getRole(), token,
            driverIdOf(user));
    }

    /** Auto-inscription : toujours CONDUCTEUR (pas d'escalade de privileges). */
    public AuthResponse register(String email, String password, String name) {
        return register(email, password, name, null, null, null);
    }

    /**
     * Inscription d'un conducteur.
     *
     * Crée le compte et sa fiche conducteur. Le compte seul ne suffit pas : sans
     * fiche, la personne n'apparaît dans aucune liste, ne peut être affectée à
     * aucune mission, et son espace reste vide. Elle aurait un accès sans avoir
     * de travail.
     *
     * @param vehicleCategories engins que la personne est habilitée à conduire.
     *        Sans habilitation, elle ne sera proposée sur aucune affectation —
     *        c'est pourquoi le formulaire les demande.
     */
    public AuthResponse register(
        String email, String password, String name,
        String phone, String licenseType, List<String> vehicleCategories
    ) {
        if (!registrationOpen) {
            throw new BusinessException("REGISTRATION_CLOSED",
                "L'inscription est fermée. Votre compte est créé par votre administrateur "
                    + "ou votre chef de projet.", 403);
        }
        if (userRepository.findByEmail(email).isPresent()) {
            throw new BusinessException("USER_EMAIL_EXISTS", "Cet email est deja utilise", 409);
        }

        // Le compte précède la fiche : c'est la fiche qui porte la relation
        // (Driver.user), la poser sur le compte ne créerait aucun lien — et le
        // conducteur resterait introuvable depuis sa session.
        User user = userRepository.save(User.builder()
            .email(email)
            .password(passwordEncoder.encode(password))
            .name(name)
            .role(UserRole.CONDUCTEUR)
            .enabled(true)
            .build());

        driverRepository.save(Driver.builder()
            .name(name)
            .email(email)
            .phone(phone == null || phone.isBlank() ? "-" : phone)
            .licenseType(licenseType)
            .status(DriverStatus.DISPONIBLE)
            .skills(toJsonArray(vehicleCategories))
            .vehicleCategories(toJsonArray(vehicleCategories))
            .user(user)
            .build());

        String token = tokenStore.issue(user);
        auditService.log(user.getId(), AuditEventType.USER_CREATED, "User", user.getId(),
            "Auto-inscription de " + email);

        return new AuthResponse(user.getId(), user.getEmail(), user.getName(), user.getRole(), token,
            driverIdOf(user));
    }

    /**
     * Identifiant de la fiche conducteur rattachee au compte, s'il y en a une.
     *
     * La recherche passe par le depot plutot que par User.getDriver() : la
     * relation est portee par Driver.user, et la lire depuis l'utilisateur
     * dependrait d'une session ouverte au moment de la serialisation.
     */
    private String driverIdOf(User user) {
        return driverRepository.findByEmail(user.getEmail())
            .map(com.smartfleet.smartfleet.entity.Driver::getId)
            .orElse(null);
    }

    public void logout(String token) {
        tokenStore.revoke(token);
    }

    /**
     * Changement de son propre mot de passe.
     *
     * <p>Ferme les autres sessions du compte : quelqu'un qui connaissait
     * l'ancien mot de passe perd l'accès. La session d'où vient la demande
     * reste ouverte.
     */
    public void changePassword(String userId, String currentToken,
                               String currentPassword, String newPassword) {
        User user = userRepository.findById(userId)
            .orElseThrow(() -> new BusinessException("USER_NOT_FOUND", "Utilisateur non trouve", 404));
        if (currentPassword == null || !passwordEncoder.matches(currentPassword, user.getPassword())) {
            throw new BusinessException("WRONG_PASSWORD", "Le mot de passe actuel est incorrect.", 400);
        }
        if (passwordEncoder.matches(newPassword, user.getPassword())) {
            throw new BusinessException("SAME_PASSWORD",
                "Le nouveau mot de passe doit être différent de l'actuel.", 400);
        }
        user.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        tokenStore.revokeAllExcept(userId, currentToken);
        demoAccounts.passwordChanged(userId);
        auditService.log(userId, AuditEventType.PASSWORD_CHANGED, "User", userId,
            "Mot de passe changé par son titulaire");
    }

    @Transactional(readOnly = true)
    public AuthResponse getUserById(String userId) {
        User user = userRepository.findById(userId)
            .orElseThrow(() -> new BusinessException("USER_NOT_FOUND", "Utilisateur non trouve", 404));
        return new AuthResponse(user.getId(), user.getEmail(), user.getName(), user.getRole(), null,
            driverIdOf(user));
    }

    /** Sérialise une liste ; un tableau vide si elle est absente. */
    private String toJsonArray(List<String> values) {
        if (values == null || values.isEmpty()) {
            return "[]";
        }
        try {
            return new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(values);
        } catch (Exception e) {
            return "[]";
        }
    }
}
