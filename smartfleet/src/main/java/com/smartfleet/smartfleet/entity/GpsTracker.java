package com.smartfleet.smartfleet.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/**
 * Boîtier GPS posé sur un engin (CDC §6), avec sa dernière position et la zone
 * d'où l'engin ne doit pas sortir. Le boîtier est reconnu par son identifiant,
 * en général l'IMEI imprimé dessus.
 */
@Entity
@Table(name = "gps_trackers", uniqueConstraints = {
    @UniqueConstraint(name = "gps_trackers_vehicle_key", columnNames = "vehicle_id"),
    @UniqueConstraint(name = "gps_trackers_device_key", columnNames = "device_id")})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GpsTracker {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "vehicle_id", nullable = false, foreignKey = @ForeignKey(name = "fk_gps_trackers_vehicle"))
    private Vehicle vehicle;

    @Column(name = "device_id", nullable = false, length = 100)
    private String deviceId;

    @Column(name = "last_latitude")
    private Double lastLatitude;

    @Column(name = "last_longitude")
    private Double lastLongitude;

    /** En km/h. */
    @Column(name = "last_speed")
    private Double lastSpeed;

    @Column(name = "last_at")
    private Instant lastAt;

    @Column(name = "zone_latitude")
    private Double zoneLatitude;

    @Column(name = "zone_longitude")
    private Double zoneLongitude;

    /** En mètres ; null sans zone. */
    @Column(name = "zone_radius")
    private Integer zoneRadius;

    public boolean isOutsideZone() {
        return zoneRadius != null && lastAt != null
            && GpsPosition.meters(zoneLatitude, zoneLongitude, lastLatitude, lastLongitude) > zoneRadius;
    }
}
