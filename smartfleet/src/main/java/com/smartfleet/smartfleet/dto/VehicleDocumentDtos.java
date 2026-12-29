package com.smartfleet.smartfleet.dto;

import com.smartfleet.smartfleet.entity.VehicleDocument;
import com.smartfleet.smartfleet.entity.VehicleDocumentStatus;
import com.smartfleet.smartfleet.entity.VehicleDocumentType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.Data;
import org.springframework.format.annotation.DateTimeFormat;

import java.time.LocalDate;
import java.time.LocalDateTime;

public final class VehicleDocumentDtos {

    private VehicleDocumentDtos() {
    }

    /** Champs du formulaire, envoyés avec le fichier (multipart/form-data). */
    @Data
    public static class CreateRequest {
        @NotBlank(message = "L'engin est obligatoire")
        private String vehicleId;

        @NotNull(message = "Le type de document est obligatoire")
        private VehicleDocumentType type;

        @Size(max = 100, message = "L'intitulé dépasse 100 caractères")
        private String label;

        @Size(max = 100, message = "Le numéro dépasse 100 caractères")
        private String reference;

        @Size(max = 100, message = "L'organisme dépasse 100 caractères")
        private String issuer;

        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
        private LocalDate issueDate;

        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
        private LocalDate expiryDate;
    }

    @Data
    @Builder
    public static class Response {
        private String id;
        private String vehicleId;
        private String vehicleCode;
        private String type;
        private String title;
        private String reference;
        private String issuer;
        private LocalDate issueDate;
        private LocalDate expiryDate;
        private String status;
        private String fileName;
        private Integer fileSize;
        private String createdByName;
        private LocalDateTime createdAt;

        public static Response from(VehicleDocument d, VehicleDocumentStatus status) {
            return Response.builder()
                .id(d.getId())
                .vehicleId(d.getVehicle().getId())
                .vehicleCode(d.getVehicle().getCode())
                .type(d.getType().name())
                .title(d.title())
                .reference(d.getReference())
                .issuer(d.getIssuer())
                .issueDate(d.getIssueDate())
                .expiryDate(d.getExpiryDate())
                .status(status.name())
                .fileName(d.getFileName())
                .fileSize(d.getFileSize())
                .createdByName(d.getCreatedBy() == null ? null : d.getCreatedBy().getName())
                .createdAt(d.getCreatedAt())
                .build();
        }
    }
}
