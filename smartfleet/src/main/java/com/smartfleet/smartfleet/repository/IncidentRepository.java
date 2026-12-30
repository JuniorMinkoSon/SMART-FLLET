package com.smartfleet.smartfleet.repository;

import com.smartfleet.smartfleet.entity.Incident;
import com.smartfleet.smartfleet.entity.IncidentStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface IncidentRepository extends JpaRepository<Incident, String> {

    List<Incident> findByVehicle_IdAndStatusNot(String vehicleId, IncidentStatus status);

    List<Incident> findByStatusNot(IncidentStatus status);

    List<Incident> findByMaintenance_Id(String maintenanceId);

    List<Incident> findByReportedBy_IdOrderByCreatedAtDesc(String userId);

    long countByVehicle_Id(String vehicleId);
}
