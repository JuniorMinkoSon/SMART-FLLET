package com.smartfleet.smartfleet.dto;

import com.smartfleet.smartfleet.entity.GpsTracker;
import jakarta.validation.constraints.*;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;

public final class GpsDtos {

    private GpsDtos() {
    }

    /** Message envoyé par Traccar à chaque point (forward.type = json) ; seuls les champs utiles sont lus. */
    public record Report(Position position, Device device) {}

    /** Vitesse en nœuds, l'unité de Traccar. */
    public record Position(Double latitude, Double longitude, Double speed, OffsetDateTime fixTime, Boolean valid) {}

    public record Device(String uniqueId) {}

    public record LinkRequest(
        @NotBlank(message = "L'identifiant du boîtier est obligatoire")
        @Size(max = 100, message = "L'identifiant dépasse 100 caractères")
        String deviceId,
        @DecimalMin("-90") @DecimalMax("90") Double zoneLatitude,
        @DecimalMin("-180") @DecimalMax("180") Double zoneLongitude,
        @Min(value = 50, message = "Le rayon de la zone est de 50 mètres au moins")
        @Max(value = 200_000, message = "Le rayon de la zone est de 200 km au plus")
        Integer zoneRadius
    ) {}

    public record Tracker(
        String vehicleId, String vehicleCode, String vehicleType, String deviceId,
        Double latitude, Double longitude, Double speed, Instant at,
        Double zoneLatitude, Double zoneLongitude, Integer zoneRadius, boolean outsideZone
    ) {
        public static Tracker from(GpsTracker t) {
            return new Tracker(t.getVehicle().getId(), t.getVehicle().getCode(), t.getVehicle().getType(),
                t.getDeviceId(), t.getLastLatitude(), t.getLastLongitude(), t.getLastSpeed(), t.getLastAt(),
                t.getZoneLatitude(), t.getZoneLongitude(), t.getZoneRadius(), t.isOutsideZone());
        }
    }

    /** Boîtier qui émet sans être rattaché à un engin. */
    public record UnknownDevice(String deviceId, Instant at) {}

    public record Overview(boolean enabled, List<Tracker> trackers, List<UnknownDevice> unknownDevices) {}

    public record Point(Instant at, double latitude, double longitude, double speed) {}

    public record Day(List<Point> points, double distanceKm, long movingMinutes, long stoppedMinutes) {}
}
