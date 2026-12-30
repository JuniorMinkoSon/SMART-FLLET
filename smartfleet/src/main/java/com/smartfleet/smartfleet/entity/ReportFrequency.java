package com.smartfleet.smartfleet.entity;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;

/** Rythme d'envoi des rapports. Chaque envoi porte sur la dernière période terminée. */
public enum ReportFrequency {
    HEBDOMADAIRE,
    MENSUEL;

    /** Dernier jour de la dernière semaine, ou du dernier mois, terminé avant ce jour. */
    public LocalDate lastPeriodEnd(LocalDate today) {
        return this == HEBDOMADAIRE
            ? today.with(TemporalAdjusters.previous(DayOfWeek.SUNDAY))
            : today.withDayOfMonth(1).minusDays(1);
    }

    public LocalDate periodStart(LocalDate end) {
        return this == HEBDOMADAIRE ? end.minusDays(6) : end.withDayOfMonth(1);
    }
}
