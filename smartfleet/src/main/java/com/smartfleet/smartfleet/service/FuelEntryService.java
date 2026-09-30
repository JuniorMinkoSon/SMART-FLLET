package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.repository.*;
import com.smartfleet.smartfleet.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class FuelEntryService {
    private final FuelEntryRepository fuelEntryRepository;
    private final MissionRepository missionRepository;
    private final AuditService auditService;

    public FuelEntry recordFuel(String missionId, String driverId, Double quantity, Integer cost, String station, String receiptUrl, String actorId) {
        Mission mission = missionRepository.findById(missionId).orElseThrow(() -> new BusinessException("MISSION_NOT_FOUND", "Mission non trouvée", 404));

        FuelEntry entry = FuelEntry.builder()
            .mission(mission)
            .quantity(quantity)
            .cost(cost)
            .station(station)
            .receiptUrl(receiptUrl)
            .build();

        FuelEntry saved = fuelEntryRepository.save(entry);

        // L'auteur etait deja recu en parametre mais n'etait pas trace : le plein
        // n'apparaissait donc ni dans l'audit ni dans l'historique du conducteur
        // qui venait pourtant de le saisir.
        auditService.log(actorId, AuditEventType.FUEL_RECORDED, "Mission", missionId,
            "Plein de " + quantity + " L"
                + (cost != null ? " pour " + cost + " FCFA" : "")
                + (station != null && !station.isBlank() ? " a " + station : ""));

        return saved;
    }

    public List<FuelEntry> getFuelEntriesByMission(String missionId) {
        return fuelEntryRepository.findByMission_Id(missionId);
    }
}
