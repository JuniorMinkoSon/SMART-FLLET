package com.smartfleet.smartfleet.service;

import java.text.Normalizer;
import java.util.Collection;
import java.util.Locale;

/**
 * Comparaison des libellés saisis à la main.
 *
 * <p>« caterpillar », « Caterpillar » et « CATERPILLAR » sont la même marque : les
 * comparer lettre à lettre créait des doublons dans les listes et les rapports.
 */
public final class Labels {

    private Labels() {
    }

    /** Forme de comparaison : sans accent, ni casse, ni espace, ni ponctuation. */
    public static String key(String value) {
        return value == null ? "" : Normalizer.normalize(value, Normalizer.Form.NFD)
            .replaceAll("[^\\p{Alnum}]", "").toLowerCase(Locale.ROOT);
    }

    /** « Chantier Nord » et « Nord » désignent le même lieu. */
    public static String siteKey(String value) {
        String key = key(value);
        return key.startsWith("chantier") && key.length() > 8 ? key.substring(8) : key;
    }

    /** Texte sans espace superflu, ou null s'il est vide. */
    public static String clean(String value) {
        return value == null || value.isBlank() ? null : value.trim().replaceAll("\\s+", " ");
    }

    /** Orthographe déjà en usage si la valeur est connue, sinon la valeur elle-même. */
    static String reuse(String value, Collection<String> known, java.util.function.UnaryOperator<String> key) {
        String cleaned = clean(value);
        if (cleaned == null) {
            return null;
        }
        String wanted = key.apply(cleaned);
        return known.stream()
            .filter(k -> k != null && !wanted.isEmpty() && key.apply(k).equals(wanted))
            .findFirst().orElse(cleaned);
    }
}
