package com.smartfleet.smartfleet.repository;

import com.smartfleet.smartfleet.entity.MaintenancePlan;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MaintenancePlanRepository extends JpaRepository<MaintenancePlan, String> {

    List<MaintenancePlan> findByVehicle_Id(String vehicleId);
}
