package com.smartfleet.smartfleet.entity;

public enum IncidentType {
    PANNE("Panne"),
    ACCIDENT("Accident"),
    VOL("Vol ou vandalisme"),
    AUTRE("Autre incident");

    private final String label;

    IncidentType(String label) {
        this.label = label;
    }

    public String getLabel() {
        return label;
    }
}
