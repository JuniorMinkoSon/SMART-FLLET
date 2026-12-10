package com.smartfleet.smartfleet.dto;

import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Retrait d'un engin du parc.
 *
 * Les compteurs de sortie sont facultatifs pour un engin interne (cession,
 * réforme) mais attendus pour un engin loué : ce sont les compteurs « au
 * retour » chez le prestataire.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ArchiveVehicleRequest {

    @Size(max = 255)
    private String reason;

    @PositiveOrZero
    private Integer exitKm;

    @PositiveOrZero
    private Integer exitEngineHours;
}
