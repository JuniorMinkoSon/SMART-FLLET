-- V006 : fiche engin complète (cahier des charges §5.1) et retrait du parc
--
-- Deux chemins créent ces colonnes : Hibernate au démarrage dans la
-- configuration par défaut (ddl-auto: update, Flyway désactivé), et ce script
-- dans docker-compose-mysql.yml, qui active Flyway et valide le schéma.

-- Identification constructeur.
ALTER TABLE vehicles ADD COLUMN brand VARCHAR(100);
ALTER TABLE vehicles ADD COLUMN model VARCHAR(100);
ALTER TABLE vehicles ADD COLUMN manufacture_year INT;

-- Heures moteur à l'entrée dans le parc, pendant de initial_km.
ALTER TABLE vehicles ADD COLUMN initial_engine_hours INT;

-- Contrat de location d'un engin externe : référence, période, tarif et
-- répartition des charges entre l'entreprise et le prestataire.
ALTER TABLE vehicles ADD COLUMN contract_reference VARCHAR(100);
ALTER TABLE vehicles ADD COLUMN contract_start_date DATE;
ALTER TABLE vehicles ADD COLUMN rental_rate BIGINT;
ALTER TABLE vehicles ADD COLUMN rental_rate_unit VARCHAR(10);
ALTER TABLE vehicles ADD COLUMN fuel_paid_by VARCHAR(20);
ALTER TABLE vehicles ADD COLUMN maintenance_paid_by VARCHAR(20);

-- Retrait du parc : l'engin sort des listes et des affectations, son
-- historique (missions, contrôles, coûts) reste rattaché à lui.
ALTER TABLE vehicles ADD COLUMN exit_km INT;
ALTER TABLE vehicles ADD COLUMN exit_engine_hours INT;
ALTER TABLE vehicles ADD COLUMN archived_at TIMESTAMP;
ALTER TABLE vehicles ADD COLUMN archive_reason VARCHAR(255);

-- Le parc courant se lit en filtrant sur archived_at IS NULL.
CREATE INDEX idx_vehicles_archived_at ON vehicles (archived_at);
