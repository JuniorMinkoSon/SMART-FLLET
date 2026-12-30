package com.smartfleet.smartfleet.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * Incident survenu entre un départ et un retour (CDC §6) : panne, accident, vol.
 *
 * <p>La réparation n'est pas décrite ici mais dans l'intervention d'atelier liée,
 * dont la clôture règle l'incident.
 */
@Entity
@Table(name = "incidents", indexes = @Index(name = "idx_incidents_vehicle", columnList = "vehicle_id"))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Incident {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "vehicle_id", nullable = false, foreignKey = @ForeignKey(name = "fk_incidents_vehicle"))
    private Vehicle vehicle;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "mission_id", foreignKey = @ForeignKey(name = "fk_incidents_mission"))
    private Mission mission;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private IncidentType type;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private IncidentStatus status;

    @Column(nullable = false, length = 1000)
    private String description;

    /** L'engin ne peut plus travailler. */
    @Column(nullable = false)
    private boolean immobilized;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "maintenance_id", foreignKey = @ForeignKey(name = "fk_incidents_maintenance"))
    private Maintenance maintenance;

    @Column(length = 1000)
    private String resolution;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "reported_by", foreignKey = @ForeignKey(name = "fk_incidents_user"))
    private User reportedBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "resolved_at")
    private LocalDateTime resolvedAt;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
    }

    public void resolve(String how) {
        status = IncidentStatus.RESOLU;
        resolution = how.length() > 1000 ? how.substring(0, 1000) : how;
        resolvedAt = LocalDateTime.now();
    }
}
