package com.smartfleet.smartfleet.entity;

/** Situation d'un document au jour de la consultation. Calculée, jamais enregistrée. */
public enum VehicleDocumentStatus {
    VALIDE,
    EXPIRE_BIENTOT,
    EXPIRE,
    /** Un document du même type a une échéance plus lointaine : celui-ci n'alerte plus. */
    REMPLACE
}
