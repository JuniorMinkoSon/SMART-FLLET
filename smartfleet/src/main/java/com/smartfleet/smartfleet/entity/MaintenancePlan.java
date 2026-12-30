package com.smartfleet.smartfleet.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;

/**
 * Entretien à refaire tous les tant de kilomètres ou d'heures moteur (CDC §6).
 * Le premier des deux compteurs atteint déclenche l'intervention.
 */
@Entity
@Table(name = "maintenance_plans",
    indexes = @Index(name = "idx_maintenance_plans_vehicle", columnList = "vehicle_id"))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MaintenancePlan {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "vehicle_id", nullable = false,
        foreignKey = @ForeignKey(name = "fk_maintenance_plans_vehicle"))
    private Vehicle vehicle;

    /** Vidange, filtres, graissage… */
    @Column(nullable = false, length = 100)
    private String label;

    @Column(name = "every_km")
    private Integer everyKm;

    @Column(name = "every_hours")
    private Integer everyHours;

    /** Compteurs au dernier entretien fait : le cycle se compte à partir d'eux. */
    @Column(name = "last_km", nullable = false)
    private Integer lastKm;

    @Column(name = "last_hours", nullable = false)
    private Integer lastHours;

    @Column(name = "last_done_on")
    private LocalDate lastDoneOn;

    /** Kilomètres restants, négatifs une fois l'échéance passée ; null sans échéance en kilomètres. */
    public Integer remainingKm() {
        return everyKm == null ? null : lastKm + everyKm - vehicle.getCurrentKm();
    }

    public Integer remainingHours() {
        return everyHours == null ? null : lastHours + everyHours - vehicle.getEngineHours();
    }

    public boolean isDue() {
        return reached(remainingKm(), 0) || reached(remainingHours(), 0);
    }

    /** Dans le dernier dixième du cycle : le temps de réserver l'atelier. */
    public boolean isSoon() {
        return !isDue() && (everyKm != null && reached(remainingKm(), everyKm / 10)
            || everyHours != null && reached(remainingHours(), everyHours / 10));
    }

    private static boolean reached(Integer remaining, int threshold) {
        return remaining != null && remaining <= threshold;
    }

    public void markDone(Vehicle at) {
        lastKm = at.getCurrentKm();
        lastHours = at.getEngineHours();
        lastDoneOn = LocalDate.now();
    }
}
