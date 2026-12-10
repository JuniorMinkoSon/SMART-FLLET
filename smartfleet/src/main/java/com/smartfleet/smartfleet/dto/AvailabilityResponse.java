package com.smartfleet.smartfleet.dto;

import com.smartfleet.smartfleet.exception.ConflictException;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * Disponibilité des engins et des opérateurs sur une période donnée.
 *
 * Chaque ligne dit si la ressource est libre et, sinon, pourquoi : immobilisée,
 * indisponible, ou déjà prise par les missions listées dans {@code conflicts}.
 * L'habilitation d'un opérateur dépend de l'engin choisi : elle n'est pas
 * jugée ici, la liste de ses catégories suffit à l'écran pour l'afficher.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AvailabilityResponse {

    private String start;
    private String end;
    private List<VehicleSlot> vehicles;
    private List<DriverSlot> drivers;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VehicleSlot {
        private String id;
        private String code;
        private String type;
        private String status;
        private boolean free;
        /** Raison de l'indisponibilité, absente si l'engin est libre. */
        private String reason;
        private List<ConflictException.ConflictDetail> conflicts;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DriverSlot {
        private String id;
        private String name;
        private String status;
        private List<String> vehicleCategories;
        private boolean free;
        private String reason;
        private List<ConflictException.ConflictDetail> conflicts;
    }
}
