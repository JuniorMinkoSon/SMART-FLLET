package com.smartfleet.smartfleet.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.Data;

import java.time.LocalDate;

public final class RentalDtos {

    private RentalDtos() {
    }

    /** Le montant n'est pas envoyé : le serveur le recalcule. */
    @Data
    public static class BillRequest {
        @NotBlank(message = "L'engin est obligatoire")
        private String vehicleId;

        @NotNull(message = "Le début de la période est obligatoire")
        private LocalDate from;

        @NotNull(message = "La fin de la période est obligatoire")
        private LocalDate to;

        /** Relevé maintenu malgré une dépense de location déjà saisie à la main. */
        private boolean confirmDuplicate;
    }

    /** Location due pour un engin externe sur la période. */
    @Data
    @Builder
    public static class Line {
        private String vehicleId;
        private String vehicleCode;
        private String vehicleType;
        private String provider;
        private String contractReference;
        /** JOUR ou HEURE ; absent si le tarif n'est pas renseigné. */
        private String unit;
        private Long rate;
        private int quantity;
        private long amount;
        /** Montant déjà enregistré par des relevés qui touchent la période. */
        private long billed;
        /** Vrai si un relevé touche la période : en refaire un compterait des jours deux fois. */
        private boolean alreadyBilled;
    }
}
