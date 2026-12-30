package com.smartfleet.smartfleet.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Corps des requêtes de gestion des comptes et des mots de passe. */
public final class AccountDtos {

    private AccountDtos() {
    }

    /** Changement de son propre mot de passe. */
    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ChangePasswordRequest {
        @NotBlank(message = "Le mot de passe actuel est obligatoire")
        private String currentPassword;

        @NotBlank(message = "Le nouveau mot de passe est obligatoire")
        @Size(min = 8, max = 72, message = "Le mot de passe doit contenir de 8 à 72 caractères")
        private String newPassword;
    }

    /** Nouveau mot de passe fixé par l'administrateur. */
    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ResetPasswordRequest {
        @NotBlank(message = "Le mot de passe est obligatoire")
        @Size(min = 8, max = 72, message = "Le mot de passe doit contenir de 8 à 72 caractères")
        private String password;
    }

    /** Activation ou désactivation d'un compte. */
    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class StatusRequest {
        @NotNull(message = "Indiquez si le compte est actif")
        private Boolean enabled;
    }

    /**
     * Réglages publics de l'écran de connexion : inscription ouverte ou non,
     * et jeu d'essai actif ou non (raccourcis vers les comptes de démonstration).
     */
    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AuthOptions {
        private boolean registrationOpen;
        private boolean demo;
    }
}
