package com.smartfleet.smartfleet.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "missions", indexes = {
    // Lus par chaque contrôle de chevauchement (engin ou opérateur, puis dates).
    @Index(name = "idx_missions_vehicle_period", columnList = "vehicle_id, start_date, end_date"),
    @Index(name = "idx_missions_driver_period", columnList = "driver_id, start_date, end_date"),
})
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Mission {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @Column(unique = true, nullable = false)
    @NotBlank
    private String code;

    @Column(nullable = false)
    @NotBlank
    private String site;

    private String client;

    @Column(name = "start_date", nullable = false)
    @NotNull
    private LocalDateTime startDate;

    @Column(name = "end_date", nullable = false)
    @NotNull
    private LocalDateTime endDate;

    /** Budget prévisionnel, facultatif (CDC §5.3) : zéro quand il n'est pas fixé. */
    @Column(nullable = false)
    @PositiveOrZero
    private Long budget;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "vehicle_id", nullable = false)
    private Vehicle vehicle;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "driver_id", nullable = false)
    private Driver driver;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private MissionStatus status = MissionStatus.AFFECTEE;

    @Column(name = "departure_km")
    private Integer departureKm;

    @Column(name = "departure_engine_hours")
    private Integer departureEngineHours;

    @Column(name = "departure_fuel")
    private Integer departureFuel;

    @Column(name = "arrival_km")
    private Integer arrivalKm;

    @Column(name = "arrival_engine_hours")
    private Integer arrivalEngineHours;

    @Column(name = "arrival_fuel")
    private Integer arrivalFuel;

    /** Motif d'annulation ; absent tant que la mission n'est pas annulée. */
    @Column(name = "cancel_reason", length = 500)
    private String cancelReason;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
        updatedAt = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
