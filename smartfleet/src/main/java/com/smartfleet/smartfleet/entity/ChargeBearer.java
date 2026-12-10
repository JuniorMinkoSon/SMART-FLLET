package com.smartfleet.smartfleet.entity;

/**
 * Qui paie une charge d'exploitation (carburant, entretien) d'un engin externe.
 *
 * Le contrat de location le fixe au cas par cas. Le noter sur la fiche évite
 * d'imputer au parc des dépenses que le prestataire doit prendre en charge, et
 * inversement.
 */
public enum ChargeBearer {
    /** L'entreprise cliente supporte la charge. */
    ENTREPRISE,
    /** Le loueur de l'engin supporte la charge. */
    PRESTATAIRE
}
