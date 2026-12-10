package com.smartfleet.smartfleet.entity;

/**
 * Unité du tarif de location d'un engin externe.
 *
 * Un camion se loue à la journée, une pelle souvent à l'heure moteur : sans
 * l'unité, un tarif de 150 000 ne dit pas s'il s'agit d'une journée ou d'une
 * heure, et le coût de location calculé à partir de lui serait faux d'un
 * facteur dix.
 */
public enum RentalRateUnit {
    JOUR,
    HEURE
}
