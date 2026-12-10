package com.smartfleet.smartfleet.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * Coûts d'exploitation d'une période (CDC §5.6 : « dépenses cumulées par
 * engin, par chantier et par période »).
 *
 * Trois sources, chacune saisie une seule fois : les pleins, les dépenses et
 * le coût des interventions d'atelier clôturées. Chaque regroupement (engin,
 * chantier, mois) répartit exactement les mêmes coûts : la somme de ses lignes
 * est égale au total.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CostReportResponse {

    /** Bornes incluses ; absentes = depuis l'origine, ou jusqu'à aujourd'hui. */
    private LocalDate from;
    private LocalDate to;
    private String generatedAt;

    private CostLine totals;

    /** Dépenses saisies de la période, par type (tous les types, même à zéro). */
    private Map<String, Long> expensesByCategory;

    /** Engins du parc, y compris sans coût, et engins retirés qui en ont un. */
    private List<CostLine> byVehicle;

    /** Chantier de la mission ; les coûts sans mission sont regroupés à part. */
    private List<CostLine> bySite;

    private List<CostLine> byMonth;

    /** Missions actives sur la période, avec leur coût réel complet. */
    private List<MissionCost> missions;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CostLine {
        /** Identifiant de l'engin, nom du chantier ou mois (AAAA-MM). */
        private String key;
        private String label;
        /** Précision affichée sous le libellé : type d'engin, nombre de missions. */
        private String detail;
        private long fuel;
        private long expenses;
        private long workshop;
        private long total;
    }

    /**
     * Budget et coût réel d'une mission.
     *
     * Le coût est celui de toute la mission, même si elle déborde de la période :
     * c'est ce coût-là qui se compare au budget.
     */
    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class MissionCost {
        private String id;
        private String code;
        private String site;
        private String client;
        private String vehicleCode;
        private String status;
        private LocalDate startDate;
        private LocalDate endDate;
        private long budget;
        private long fuel;
        private long expenses;
        private long total;
        /** Coût réel en pourcentage du budget ; absent sans budget. */
        private Integer budgetRatio;
    }
}
