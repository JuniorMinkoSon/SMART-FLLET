package com.smartfleet.smartfleet.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Document administratif d'un engin : carte grise, assurance, visite technique.
 *
 * <p>Un renouvellement est un nouveau document ; l'ancien reste, pour l'historique.
 * Le fichier joint est dans {@link VehicleDocumentFile} : lister les documents
 * ne charge ainsi jamais leur contenu.
 */
@Entity
@Table(name = "vehicle_documents",
    indexes = @Index(name = "idx_vehicle_documents_vehicle", columnList = "vehicle_id"))
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class VehicleDocument {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "vehicle_id", nullable = false,
        foreignKey = @ForeignKey(name = "fk_vehicle_documents_vehicle"))
    private Vehicle vehicle;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private VehicleDocumentType type;

    /** Intitulé, obligatoire pour le type AUTRE. */
    @Column(length = 100)
    private String label;

    /** Numéro de police, de procès-verbal, de carte grise. */
    @Column(length = 100)
    private String reference;

    /** Assureur, centre de contrôle. */
    @Column(length = 100)
    private String issuer;

    @Column(name = "issue_date")
    private LocalDate issueDate;

    /** Dernier jour de validité ; absent pour un document qui n'expire pas. */
    @Column(name = "expiry_date")
    private LocalDate expiryDate;

    /** Absents tant qu'aucun fichier n'est joint. */
    @Column(name = "file_name", length = 255)
    private String fileName;

    @Column(name = "file_type", length = 50)
    private String fileType;

    @Column(name = "file_size")
    private Integer fileSize;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "created_by", foreignKey = @ForeignKey(name = "fk_vehicle_documents_user"))
    private User createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
    }

    /** « Assurance », ou l'intitulé saisi pour un autre document. */
    public String title() {
        return type == VehicleDocumentType.AUTRE && label != null ? label : type.getLabel();
    }
}
