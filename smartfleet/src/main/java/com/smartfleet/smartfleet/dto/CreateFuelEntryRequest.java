package com.smartfleet.smartfleet.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CreateFuelEntryRequest {
    @NotNull(message = "La quantité est obligatoire")
    @Positive(message = "La quantité doit être supérieure à zéro")
    private Double quantity;

    @NotNull(message = "Le montant est obligatoire")
    @Positive(message = "Le montant doit être supérieur à zéro")
    private Integer cost;

    @NotBlank(message = "La station est obligatoire")
    private String station;

    private String receiptUrl;

    /** Date du plein ; absente, celle du jour. */
    private LocalDate date;

    /** Compteur kilométrique au ravitaillement, facultatif. */
    @PositiveOrZero(message = "Le kilométrage ne peut pas être négatif")
    private Integer km;

    /** Saisie maintenue malgré un doublon signalé (voir DuplicateGuard). */
    private Boolean confirmDuplicate;
}
