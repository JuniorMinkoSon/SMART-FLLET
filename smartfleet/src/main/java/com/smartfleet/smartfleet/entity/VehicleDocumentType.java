package com.smartfleet.smartfleet.entity;

/** Pièces administratives d'un engin (CDC §6). */
public enum VehicleDocumentType {
    CARTE_GRISE("Carte grise", false),
    ASSURANCE("Assurance", true),
    VISITE_TECHNIQUE("Visite technique", true),
    AUTRE("Autre document", false);

    private final String label;
    private final boolean expiryRequired;

    VehicleDocumentType(String label, boolean expiryRequired) {
        this.label = label;
        this.expiryRequired = expiryRequired;
    }

    public String getLabel() {
        return label;
    }

    /** Une assurance sans échéance ne pourrait jamais alerter : la date est exigée. */
    public boolean isExpiryRequired() {
        return expiryRequired;
    }
}
