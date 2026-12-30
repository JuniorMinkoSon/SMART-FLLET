package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.entity.Mission;
import com.smartfleet.smartfleet.entity.Vehicle;
import com.smartfleet.smartfleet.repository.MissionRepository;
import com.smartfleet.smartfleet.repository.VehicleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Stream;

/**
 * Marques, prestataires, chantiers et clients : une seule orthographe par valeur.
 *
 * <p>Ils restent saisis librement, sans liste à administrer, mais une valeur déjà
 * connue reprend l'orthographe en usage. Sans cela, un chantier écrit de deux
 * façons se dédoublait dans le rapport des coûts.
 */
@Component
@RequiredArgsConstructor
public class ReferenceValues {

    /** Abréviations et variantes courantes, par clé de comparaison. */
    private static final Map<String, String> BRANDS = Map.ofEntries(
        Map.entry("cat", "Caterpillar"),
        Map.entry("caterpillar", "Caterpillar"),
        Map.entry("mercedes", "Mercedes-Benz"),
        Map.entry("mercedesbenz", "Mercedes-Benz"),
        Map.entry("renaulttrucks", "Renault Trucks"),
        Map.entry("johndeere", "John Deere"),
        Map.entry("komatsu", "Komatsu"),
        Map.entry("volvo", "Volvo"),
        Map.entry("jcb", "JCB"),
        Map.entry("man", "MAN"));

    private final VehicleRepository vehicleRepository;
    private final MissionRepository missionRepository;

    /** @param selfId engin en cours de modification : sa propre valeur ne doit pas empêcher de la corriger */
    public String brand(String value, String selfId) {
        String known = BRANDS.get(Labels.key(value));
        return known != null ? known : Labels.reuse(value, others(selfId, Vehicle::getBrand), Labels::key);
    }

    public String provider(String value, String selfId) {
        return Labels.reuse(value, others(selfId, Vehicle::getOwnerCompany), Labels::key);
    }

    /** Les chantiers des missions et ceux des engins sont les mêmes lieux. */
    public String site(String value, String selfId) {
        List<String> known = Stream.concat(
            missionRepository.findAll().stream().map(Mission::getSite),
            others(selfId, Vehicle::getSite).stream()).filter(Objects::nonNull).toList();
        return Labels.reuse(value, known, Labels::siteKey);
    }

    public String client(String value) {
        return Labels.reuse(value, missionRepository.findAll().stream()
            .map(Mission::getClient).filter(Objects::nonNull).toList(), Labels::key);
    }

    private List<String> others(String selfId, Function<Vehicle, String> field) {
        return vehicleRepository.findAll().stream()
            .filter(v -> !v.getId().equals(selfId))
            .map(field).filter(Objects::nonNull).toList();
    }
}
