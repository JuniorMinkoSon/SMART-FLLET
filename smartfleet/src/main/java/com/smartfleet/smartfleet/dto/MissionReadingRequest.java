package com.smartfleet.smartfleet.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Relevé saisi par le conducteur au départ ou au retour (CDC §5.4).
 *
 * Compteurs, carburant et la checklist d'état. La checklist est obligatoire :
 * sans elle, le contrôle de départ ou de retour n'est qu'un relevé de
 * compteur, et la question posée après un incident (« qui a vérifié les
 * freins, et quand ? ») reste sans réponse.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class MissionReadingRequest {

    @NotNull
    @PositiveOrZero
    private Integer km;

    @NotNull
    @PositiveOrZero
    private Integer engineHours;

    /** Niveau de carburant, en pourcentage du réservoir. */
    @NotNull
    @Min(0)
    @Max(100)
    private Integer fuel;

    @NotNull(message = "la checklist d'état est obligatoire")
    @Valid
    private Checklist checklist;

    /** Description du défaut. Exigée dès qu'un point est signalé en défaut. */
    @Size(max = 2000)
    private String anomaly;

    /** Les quatre points de la checklist du CDC. Vrai = conforme. */
    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Checklist {
        @NotNull
        private Boolean tyresOk;
        @NotNull
        private Boolean brakesOk;
        @NotNull
        private Boolean lightsOk;
        @NotNull
        private Boolean bodyworkOk;

        public boolean hasFault() {
            return !(tyresOk && brakesOk && lightsOk && bodyworkOk);
        }
    }
}
