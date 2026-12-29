package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.entity.VehicleDocument;
import com.smartfleet.smartfleet.entity.VehicleDocumentStatus;

import java.time.LocalDate;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Validité des documents. Partagée par la fiche de l'engin et les alertes, qui doivent dire la même chose. */
public final class VehicleDocumentRules {

    /** Le temps d'obtenir un rendez-vous de visite technique ou un nouveau contrat. */
    public static final int EXPIRY_WARNING_DAYS = 30;

    /** Sans échéance, un document n'expire jamais : il passe après toutes les dates. */
    private static final Comparator<VehicleDocument> BY_VALIDITY = Comparator
        .comparing(VehicleDocument::getExpiryDate, Comparator.nullsLast(Comparator.naturalOrder()))
        .thenComparing(VehicleDocument::getCreatedAt, Comparator.nullsFirst(Comparator.naturalOrder()));

    private VehicleDocumentRules() {
    }

    /** Situation de chaque document, par identifiant. Accepte les documents de plusieurs engins. */
    public static Map<String, VehicleDocumentStatus> statuses(Collection<VehicleDocument> documents, LocalDate today) {
        Map<String, VehicleDocument> current = new HashMap<>();
        for (VehicleDocument d : documents) {
            current.merge(family(d), d, (a, b) -> BY_VALIDITY.compare(a, b) >= 0 ? a : b);
        }
        Map<String, VehicleDocumentStatus> result = new HashMap<>();
        for (VehicleDocument d : documents) {
            result.put(d.getId(), current.get(family(d)).getId().equals(d.getId())
                ? byDate(d.getExpiryDate(), today) : VehicleDocumentStatus.REMPLACE);
        }
        return result;
    }

    private static VehicleDocumentStatus byDate(LocalDate expiry, LocalDate today) {
        if (expiry == null || expiry.isAfter(today.plusDays(EXPIRY_WARNING_DAYS))) {
            return VehicleDocumentStatus.VALIDE;
        }
        return expiry.isBefore(today) ? VehicleDocumentStatus.EXPIRE : VehicleDocumentStatus.EXPIRE_BIENTOT;
    }

    /** Documents qui se remplacent l'un l'autre : même engin, même type, même intitulé. */
    private static String family(VehicleDocument d) {
        return d.getVehicle().getId() + "|" + d.getType() + "|" + d.title().trim().toLowerCase(Locale.FRENCH);
    }
}
