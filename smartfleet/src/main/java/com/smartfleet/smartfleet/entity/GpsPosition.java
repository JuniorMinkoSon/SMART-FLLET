package com.smartfleet.smartfleet.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/** Point relevé par un boîtier : la suite des points d'un jour donne le trajet. */
@Entity
@Table(name = "gps_positions", uniqueConstraints =
    @UniqueConstraint(name = "gps_positions_vehicle_time_key", columnNames = {"vehicle_id", "recorded_at"}))
@Getter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GpsPosition {

    private static final double EARTH_RADIUS_M = 6_371_000;

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "vehicle_id", nullable = false, foreignKey = @ForeignKey(name = "fk_gps_positions_vehicle"))
    private Vehicle vehicle;

    @Column(name = "recorded_at", nullable = false)
    private Instant recordedAt;

    @Column(nullable = false)
    private double latitude;

    @Column(nullable = false)
    private double longitude;

    /** En km/h. */
    @Column(nullable = false)
    private double speed;

    /** Distance à vol d'oiseau entre deux points. */
    public static double meters(double lat1, double lon1, double lat2, double lon2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.pow(Math.sin(dLat / 2), 2)
            + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * Math.pow(Math.sin(dLon / 2), 2);
        return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
    }
}
