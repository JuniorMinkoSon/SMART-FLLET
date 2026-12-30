package com.smartfleet.smartfleet.entity;

import java.util.List;

public enum MissionStatus {
    AFFECTEE,
    EN_COURS,
    CONTROLE,
    CLOTUREE,
    /** Annulée avant le départ : elle libère l'engin et l'opérateur, mais reste consultable. */
    ANNULEE;

    /** États terminaux : la mission n'engage plus ni l'engin ni l'opérateur. */
    public static final List<MissionStatus> FINISHED = List.of(CLOTUREE, ANNULEE);

    public boolean isFinished() {
        return FINISHED.contains(this);
    }
}
