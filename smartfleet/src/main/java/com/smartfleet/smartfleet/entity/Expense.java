package com.smartfleet.smartfleet.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Dépense d'exploitation rattachée à un engin, et à une mission quand elle
 * en relève (CDC §5.5).
 */
@Entity
@Table(name = "expenses", indexes = {
    @Index(name = "idx_expenses_vehicle", columnList = "vehicle_id"),
    @Index(name = "idx_expenses_mission", columnList = "mission_id"),
    @Index(name = "idx_expenses_date", columnList = "expense_date"),
}, uniqueConstraints = @UniqueConstraint(name = "uk_expenses_rental", columnNames = {"vehicle_id", "rental_from"}))
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Expense {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "vehicle_id", nullable = false)
    private Vehicle vehicle;

    /** Mission concernée ; absente pour une dépense hors mission (pièces au dépôt). */
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "mission_id")
    private Mission mission;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ExpenseCategory category;

    @Column(nullable = false, length = 255)
    private String label;

    /** Montant en francs CFA. */
    @Column(nullable = false)
    private Long amount;

    /** Date de la dépense (et non de la saisie) : c'est elle qui la range dans sa période. */
    @Column(name = "expense_date", nullable = false)
    private LocalDate expenseDate;

    /** Numéro de facture ou de reçu. */
    @Column(length = 100)
    private String reference;

    /**
     * Relevé de location d'un engin externe : période couverte (bornes
     * incluses) et jours ou heures facturés. Absents pour une autre dépense.
     */
    @Column(name = "rental_from")
    private LocalDate rentalFrom;

    @Column(name = "rental_to")
    private LocalDate rentalTo;

    @Column(name = "rental_quantity")
    private Integer rentalQuantity;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "created_by")
    private User createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
    }
}
