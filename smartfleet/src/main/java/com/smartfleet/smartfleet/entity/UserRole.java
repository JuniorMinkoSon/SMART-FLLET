package com.smartfleet.smartfleet.entity;

/**
 * Les quatre profils d'accès.
 *
 * <p>Les codes sont ceux déjà stockés en base et portés par les sessions ; seuls
 * les libellés affichés suivent le vocabulaire du CDC (§5.3.1) :
 * GESTIONNAIRE est le <b>chef de projet</b>, CONDUCTEUR est l'<b>opérateur</b>.
 * Renommer les codes aurait imposé une migration des comptes sans rien changer
 * aux droits.
 */
public enum UserRole {
    ADMIN("admin"),
    /** Chef de projet : crée les missions, affecte, valide les retours. */
    GESTIONNAIRE("gestionnaire"),
    /** Opérateur : prend l'engin sur le terrain, saisit départ et retour. */
    CONDUCTEUR("conducteur"),
    /**
     * Direction générale : consultation seule (tableau de bord, alertes,
     * rapports, coûts, flotte et missions). CDC §5.6 : « vue de synthèse
     * destinée à la direction ».
     */
    DG("dg");

    private final String value;

    UserRole(String value) {
        this.value = value;
    }

    public String getValue() {
        return value;
    }
}
