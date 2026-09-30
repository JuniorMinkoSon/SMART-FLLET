package com.smartfleet.smartfleet.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "audit_events")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuditEvent {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @Column(name = "actor_id", nullable = false)
    private String actorId;

    /*
     * Stocke en texte libre, pas en enumeration SQL. Laisse a lui-meme,
     * Hibernate genere une contrainte qui enumere les valeurs connues au moment
     * de creer la table ; tout type ajoute ensuite au code est alors refuse par
     * la base (« Valeur non permise pour la colonne ») jusqu'a une migration
     * manuelle. Un journal d'audit a vocation a accueillir de nouveaux types
     * d'evenements — il ne doit pas en faire un incident.
     */
    @Enumerated(EnumType.STRING)
    @Column(name = "event_type", nullable = false, length = 50, columnDefinition = "VARCHAR(50)")
    private AuditEventType eventType;

    @Column(nullable = false)
    private String entityType;

    private String entityId;

    private String missionId;

    @Column(length = 4000)
    private String details;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
    }
}
