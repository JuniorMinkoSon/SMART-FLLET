package com.smartfleet.smartfleet.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import lombok.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "fuel_entries", indexes = @Index(name = "idx_fuel_entries_mission", columnList = "mission_id"))
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FuelEntry {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "mission_id", nullable = false)
    private Mission mission;

    @Column(nullable = false)
    @Positive
    private Double quantity;

    @Column(nullable = false)
    @Positive
    private Integer cost;

    private String station;

    /** Date du ravitaillement (et non de la saisie) : c'est elle qui le range dans sa période. */
    @Column(name = "fuel_date", nullable = false)
    private LocalDate fuelDate;

    /** Compteur relevé à la pompe (CDC §5.5), facultatif : un engin sans compteur kilométrique n'en a pas. */
    @Column(name = "km_reading")
    private Integer kmReading;

    private String receiptUrl;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
        if (fuelDate == null) {
            fuelDate = createdAt.toLocalDate();
        }
    }
}
