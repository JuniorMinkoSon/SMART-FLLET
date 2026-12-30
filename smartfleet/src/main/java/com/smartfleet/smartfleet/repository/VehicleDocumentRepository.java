package com.smartfleet.smartfleet.repository;

import com.smartfleet.smartfleet.entity.VehicleDocument;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface VehicleDocumentRepository extends JpaRepository<VehicleDocument, String> {

    List<VehicleDocument> findByVehicle_Id(String vehicleId);

    long countByVehicle_Id(String vehicleId);
}
