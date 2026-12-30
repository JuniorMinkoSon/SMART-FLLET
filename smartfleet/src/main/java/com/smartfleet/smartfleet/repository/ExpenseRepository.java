package com.smartfleet.smartfleet.repository;

import com.smartfleet.smartfleet.entity.Expense;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ExpenseRepository extends JpaRepository<Expense, String> {

    /** Nombre de dépenses d'un engin : une seule suffit à interdire sa suppression. */
    long countByVehicle_Id(String vehicleId);
}
