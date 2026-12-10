package com.smartfleet.smartfleet.entity;

/**
 * Postes de dépense du CDC (§5.5) : péage, lavage, réparation, pièces,
 * location d'engin externe.
 *
 * <p>Le carburant n'en fait pas partie : il est saisi en pleins, avec les
 * litres, pour calculer la consommation.
 */
public enum ExpenseCategory {
    PEAGE,
    LAVAGE,
    REPARATION,
    PIECES,
    LOCATION,
    AUTRE
}
