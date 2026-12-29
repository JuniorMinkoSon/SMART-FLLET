package com.smartfleet.smartfleet.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CancelMissionRequest {
    @NotBlank(message = "Indiquez le motif de l'annulation")
    @Size(max = 500, message = "Le motif dépasse 500 caractères")
    private String reason;
}
