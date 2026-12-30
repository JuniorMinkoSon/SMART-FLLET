package com.smartfleet.smartfleet.repository;

import com.smartfleet.smartfleet.entity.Inspection;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface InspectionRepository extends JpaRepository<Inspection, String> {

    List<Inspection> findByVehicle_IdOrderByCreatedAtDesc(String vehicleId);

    List<Inspection> findByMission_IdOrderByCreatedAtDesc(String missionId);

    /** Nombre de contrôles d'un engin : un seul suffit à interdire sa suppression. */
    long countByVehicle_Id(String vehicleId);
}
