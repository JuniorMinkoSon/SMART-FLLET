package com.smartfleet.smartfleet.dto;

import com.smartfleet.smartfleet.entity.MaintenancePlan;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.Data;

import java.time.LocalDate;

public final class MaintenancePlanDtos {

    private MaintenancePlanDtos() {
    }

    @Data
    public static class CreateRequest {
        @NotBlank(message = "L'engin est obligatoire")
        private String vehicleId;

        @NotBlank(message = "Nommez l'entretien (vidange, filtres…)")
        @Size(max = 100, message = "Le nom dépasse 100 caractères")
        private String label;

        @Positive(message = "L'intervalle doit être supérieur à zéro")
        private Integer everyKm;

        @Positive(message = "L'intervalle doit être supérieur à zéro")
        private Integer everyHours;

        /** Compteurs au dernier entretien ; absents, ceux d'aujourd'hui. */
        @PositiveOrZero(message = "Le kilométrage ne peut pas être négatif")
        private Integer lastKm;

        @PositiveOrZero(message = "Les heures ne peuvent pas être négatives")
        private Integer lastHours;
    }

    @Data
    @Builder
    public static class Response {
        private String id;
        private String vehicleId;
        private String vehicleCode;
        private String label;
        private Integer everyKm;
        private Integer everyHours;
        private Integer remainingKm;
        private Integer remainingHours;
        private LocalDate lastDoneOn;
        /** OK, BIENTOT ou ECHU. */
        private String state;
        /** Vrai si l'intervention est déjà ouverte à l'atelier. */
        private boolean open;

        public static Response from(MaintenancePlan p, boolean open) {
            return Response.builder()
                .id(p.getId())
                .vehicleId(p.getVehicle().getId())
                .vehicleCode(p.getVehicle().getCode())
                .label(p.getLabel())
                .everyKm(p.getEveryKm())
                .everyHours(p.getEveryHours())
                .remainingKm(p.remainingKm())
                .remainingHours(p.remainingHours())
                .lastDoneOn(p.getLastDoneOn())
                .state(p.isDue() ? "ECHU" : p.isSoon() ? "BIENTOT" : "OK")
                .open(open)
                .build();
        }
    }
}
