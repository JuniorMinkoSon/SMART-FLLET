package com.smartfleet.smartfleet.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Envoi automatique des rapports par mail (CDC §6). Une seule ligne : un réglage pour toute l'entreprise. */
@Entity
@Table(name = "report_schedules")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReportSchedule {

    public static final String ID = "default";

    @Id
    private String id;

    @Column(nullable = false)
    private boolean enabled;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ReportFrequency frequency;

    /** Adresses séparées par une virgule. */
    @Column(nullable = false, length = 1000)
    private String recipients;

    /** Fin de la dernière période traitée : une période ne part qu'une fois. */
    @Column(name = "last_period_end")
    private LocalDate lastPeriodEnd;

    @Column(name = "last_sent_at")
    private LocalDateTime lastSentAt;

    /** Motif du dernier échec, effacé par l'envoi suivant. */
    @Column(name = "last_error", length = 500)
    private String lastError;

    public List<String> recipientList() {
        return recipients.isBlank() ? List.of() : List.of(recipients.split(","));
    }
}
