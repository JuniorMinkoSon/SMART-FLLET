package com.smartfleet.smartfleet.dto;

import com.smartfleet.smartfleet.entity.Incident;
import com.smartfleet.smartfleet.entity.IncidentType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.Data;

import java.time.LocalDateTime;

public final class IncidentDtos {

    private IncidentDtos() {
    }

    @Data
    public static class CreateRequest {
        @NotBlank(message = "L'engin est obligatoire")
        private String vehicleId;

        private String missionId;

        @NotNull(message = "Le type d'incident est obligatoire")
        private IncidentType type;

        @NotBlank(message = "Décrivez ce qui s'est passé")
        @Size(max = 1000, message = "La description dépasse 1000 caractères")
        private String description;

        private boolean immobilized;
    }

    @Data
    public static class ResolveRequest {
        @NotBlank(message = "Indiquez comment l'incident a été réglé")
        @Size(max = 1000, message = "Le texte dépasse 1000 caractères")
        private String resolution;
    }

    @Data
    @Builder
    public static class Response {
        private String id;
        private String vehicleId;
        private String vehicleCode;
        private String missionCode;
        private String type;
        private String typeLabel;
        private String status;
        private String description;
        private boolean immobilized;
        private String resolution;
        private String reportedByName;
        private LocalDateTime createdAt;
        private LocalDateTime resolvedAt;

        public static Response from(Incident i) {
            return Response.builder()
                .id(i.getId())
                .vehicleId(i.getVehicle().getId())
                .vehicleCode(i.getVehicle().getCode())
                .missionCode(i.getMission() == null ? null : i.getMission().getCode())
                .type(i.getType().name())
                .typeLabel(i.getType().getLabel())
                .status(i.getStatus().name())
                .description(i.getDescription())
                .immobilized(i.isImmobilized())
                .resolution(i.getResolution())
                .reportedByName(i.getReportedBy() == null ? null : i.getReportedBy().getName())
                .createdAt(i.getCreatedAt())
                .resolvedAt(i.getResolvedAt())
                .build();
        }
    }
}
