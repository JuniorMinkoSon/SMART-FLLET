package com.smartfleet.smartfleet.dto;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ValidateMissionRequest {
    /** true = retour conforme (cloture), false = engin envoye en maintenance. */
    private Boolean isConform;

    /**
     * Motif d'un retour non conforme. Repris dans l'intervention ouverte :
     * c'est ce que l'atelier lira pour savoir quoi regarder.
     */
    @Size(max = 1000)
    private String reason;
}
