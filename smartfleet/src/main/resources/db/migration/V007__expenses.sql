-- V007 : dépenses d'exploitation (CDC §5.5)
--
-- Péages, lavages, réparations, pièces, location d'engins externes. Le
-- carburant a sa propre table (fuel_entries, avec les litres) et le coût des
-- interventions d'atelier est porté par maintenances.cost : les ressaisir ici
-- les compterait deux fois.
CREATE TABLE expenses (
    id            VARCHAR(36) PRIMARY KEY,

    -- Toujours rattachée à un engin : c'est la base des coûts cumulés par engin.
    vehicle_id    VARCHAR(36) NOT NULL REFERENCES vehicles (id),

    -- Facultative : des pièces achetées pour un engin au dépôt ne concernent
    -- aucune mission. Renseignée, elle entre dans le coût réel de la mission,
    -- comparé à son budget.
    mission_id    VARCHAR(36) REFERENCES missions (id),

    category      VARCHAR(20) NOT NULL,
    label         VARCHAR(255) NOT NULL,

    -- Montant en francs CFA, sans décimales.
    amount        BIGINT NOT NULL,

    -- Date de la dépense, distincte de la date de saisie : une facture arrive
    -- souvent après coup, et c'est la date de la dépense qui la range dans sa
    -- période.
    expense_date  DATE NOT NULL,

    -- Numéro de facture ou de reçu, pour retrouver la pièce justificative.
    reference     VARCHAR(100),

    created_by    VARCHAR(36) REFERENCES users (id),
    created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_expense_category
        CHECK (category IN ('PEAGE', 'LAVAGE', 'REPARATION', 'PIECES', 'LOCATION', 'AUTRE')),
    CONSTRAINT chk_expense_amount CHECK (amount > 0)
);

CREATE INDEX idx_expenses_vehicle ON expenses (vehicle_id);
CREATE INDEX idx_expenses_mission ON expenses (mission_id);
CREATE INDEX idx_expenses_date ON expenses (expense_date);
