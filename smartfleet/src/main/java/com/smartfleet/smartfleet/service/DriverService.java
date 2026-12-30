package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.entity.Driver;
import com.smartfleet.smartfleet.entity.DriverStatus;
import com.smartfleet.smartfleet.entity.User;
import com.smartfleet.smartfleet.entity.UserRole;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.DriverRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.smartfleet.smartfleet.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import com.fasterxml.jackson.databind.ObjectMapper;

@Service
@RequiredArgsConstructor
@Transactional
public class DriverService {
    private final DriverRepository driverRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public Driver save(Driver driver) {
        if (driverRepository.findByEmail(driver.getEmail()).isPresent()) {
            throw new BusinessException("DRIVER_EMAIL_EXISTS", "Email déjà utilisé", 409);
        }
        return driverRepository.save(driver);
    }

    /**
     * Crée un conducteur et son compte d'accès.
     *
     * Les deux sont indissociables : un conducteur sans compte ne peut pas se
     * connecter, donc ne voit jamais ses missions, ne saisit ni départ ni retour.
     * La fiche existerait sans que personne ne puisse s'en servir.
     *
     * @param password mot de passe initial, à transmettre au conducteur. Absent,
     *        un mot de passe est engendré et retourné une seule fois.
     */
    /** Résultat d'une création : la fiche, et le mot de passe réellement appliqué. */
    public record CreatedDriver(Driver driver, String password, boolean generated) {
    }

    public CreatedDriver createDriver(
        String name, String email, String phone,
        String matricule, String licenseType, LocalDate licenseExpiryDate,
        List<String> skills, List<String> vehicleCategories,
        String password
    ) {
        // Le matricule d'abord : l'adresse en est déduite, et le message
        // « email déjà utilisé » n'aiderait pas à trouver le doublon.
        if (matricule != null && !matricule.isBlank()
            && driverRepository.existsByMatriculeIgnoreCase(matricule.trim())) {
            throw new BusinessException("MATRICULE_EXISTS", "Ce matricule est déjà attribué", 409);
        }
        driverRepository.findAll().stream()
            .filter(d -> Labels.key(d.getName()).equals(Labels.key(name)) && phoneKey(d.getPhone()).equals(phoneKey(phone)))
            .findFirst()
            .ifPresent(d -> {
                throw new BusinessException("DRIVER_EXISTS",
                    "L'opérateur " + d.getName() + " a déjà une fiche avec ce numéro de téléphone.", 409);
            });
        if (driverRepository.existsByEmailIgnoreCase(email)) {
            throw new BusinessException("DRIVER_EMAIL_EXISTS", "Email déjà utilisé", 409);
        }
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new BusinessException("USER_EMAIL_EXISTS",
                "Un compte utilise déjà cette adresse", 409);
        }

        try {
            String skillsJson = toJsonArray(skills);
            String categoriesJson = toJsonArray(vehicleCategories);

            Driver driver = Driver.builder()
                .name(name)
                .email(email)
                .phone(phone)
                .matricule(matricule == null || matricule.isBlank() ? null : matricule.trim())
                .licenseType(licenseType)
                .licenseExpiryDate(licenseExpiryDate)
                .status(DriverStatus.DISPONIBLE)
                .skills(skillsJson)
                .vehicleCategories(categoriesJson)
                .build();

            boolean generated = password == null || password.isBlank();
            String applied = generated ? defaultPassword() : password;

            // Le compte est créé dans la même transaction : un conducteur
            // enregistré sans accès serait un conducteur inutilisable.
            //
            // Il précède la fiche car c'est elle qui porte la relation
            // (Driver.user) : la poser sur le compte ne créerait aucun lien.
            User account = userRepository.save(User.builder()
                .name(name)
                .email(email)
                .password(passwordEncoder.encode(applied))
                .role(UserRole.CONDUCTEUR)
                .enabled(true)
                .build());

            driver.setUser(account);
            Driver saved = driverRepository.save(driver);

            // Le mot de passe en clair ne franchit cette frontière qu'ici : il
            // est haché en base, et ne pourra plus être relu.
            return new CreatedDriver(saved, applied, generated);
        } catch (Exception e) {
            throw new BusinessException("SKILLS_ERROR", "Erreur lors du traitement des compétences", 400);
        }
    }

    /** Dix derniers chiffres : « +225 07 00 00 00 01 » et « 0700000001 » sont le même numéro. */
    private static String phoneKey(String phone) {
        String digits = phone == null ? "" : phone.replaceAll("\\D", "");
        return digits.substring(Math.max(0, digits.length() - 10));
    }

    public Optional<Driver> getDriverById(String id) {
        return driverRepository.findById(id);
    }

    /** Fiche du conducteur connecte. Vide pour un compte sans fiche. */
    public java.util.Optional<Driver> getDriverByUserId(String userId) {
        return driverRepository.findByUserId(userId);
    }

    public List<Driver> getAllDrivers() {
        return driverRepository.findAll();
    }

    public List<Driver> getAvailableDrivers() {
        return driverRepository.findByStatus(DriverStatus.DISPONIBLE);
    }

    /** Sérialise une liste, un tableau vide si elle est absente. */
    private String toJsonArray(List<String> values) throws Exception {
        return values != null && !values.isEmpty()
            ? objectMapper.writeValueAsString(values)
            : "[]";
    }

    /**
     * Mot de passe engendré quand aucun n'est fourni.
     *
     * Volontairement aléatoire plutôt qu'une valeur commune : un mot de passe
     * par défaut identique pour tous les conducteurs serait connu de tous dès
     * le premier compte créé.
     */
    private String defaultPassword() {
        return "SF-" + java.util.UUID.randomUUID().toString().substring(0, 8);
    }

    /**
     * Réinitialise le mot de passe d'un conducteur et retourne le nouveau.
     *
     * Seul moyen de rendre l'accès à quelqu'un qui l'a perdu : l'ancien est
     * haché, donc irrécupérable. Le nouveau est affiché une fois, comme à la
     * création.
     */
    public String resetPassword(String driverId, String newPassword) {
        Driver driver = driverRepository.findById(driverId)
            .orElseThrow(() -> new BusinessException("DRIVER_NOT_FOUND",
                "Conducteur non trouvé", 404));

        User account = userRepository.findByEmail(driver.getEmail())
            .orElseThrow(() -> new BusinessException("ACCOUNT_NOT_FOUND",
                "Ce conducteur n'a pas de compte d'accès. Recréez sa fiche.", 404));

        String applied = newPassword == null || newPassword.isBlank()
            ? defaultPassword()
            : newPassword;

        account.setPassword(passwordEncoder.encode(applied));
        userRepository.save(account);

        return applied;
    }
}
