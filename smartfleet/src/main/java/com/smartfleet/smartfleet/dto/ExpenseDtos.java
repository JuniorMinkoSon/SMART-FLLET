package com.smartfleet.smartfleet.dto;

import com.smartfleet.smartfleet.entity.Expense;
import com.smartfleet.smartfleet.entity.ExpenseCategory;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;

public final class ExpenseDtos {

    private ExpenseDtos() {
    }

    /**
     * Saisie d'une dépense. L'engin est déduit de la mission quand elle est
     * donnée ; sans mission, il est obligatoire.
     */
    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CreateRequest {
        private String vehicleId;

        private String missionId;

        @NotNull(message = "Le type de dépense est obligatoire")
        private ExpenseCategory category;

        @NotBlank(message = "Le libellé est obligatoire")
        @Size(max = 255, message = "Le libellé dépasse 255 caractères")
        private String label;

        @NotNull(message = "Le montant est obligatoire")
        @Positive(message = "Le montant doit être supérieur à zéro")
        private Long amount;

        @NotNull(message = "La date est obligatoire")
        private LocalDate date;

        @Size(max = 100, message = "La référence dépasse 100 caractères")
        private String reference;

        /** Saisie maintenue malgré un doublon signalé (voir DuplicateGuard). */
        private Boolean confirmDuplicate;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class Response {
        private String id;
        private String vehicleId;
        private String vehicleCode;
        private String missionId;
        private String missionCode;
        private String category;
        private String label;
        private Long amount;
        private LocalDate date;
        private String reference;
        /** Relevé de location : période et quantité facturées. */
        private LocalDate rentalFrom;
        private LocalDate rentalTo;
        private Integer rentalQuantity;
        private String createdByName;
        private LocalDateTime createdAt;

        public static Response from(Expense e) {
            return Response.builder()
                .id(e.getId())
                .vehicleId(e.getVehicle().getId())
                .vehicleCode(e.getVehicle().getCode())
                .missionId(e.getMission() == null ? null : e.getMission().getId())
                .missionCode(e.getMission() == null ? null : e.getMission().getCode())
                .category(e.getCategory().name())
                .label(e.getLabel())
                .amount(e.getAmount())
                .date(e.getExpenseDate())
                .reference(e.getReference())
                .rentalFrom(e.getRentalFrom())
                .rentalTo(e.getRentalTo())
                .rentalQuantity(e.getRentalQuantity())
                .createdByName(e.getCreatedBy() == null ? null : e.getCreatedBy().getName())
                .createdAt(e.getCreatedAt())
                .build();
        }
    }
}
