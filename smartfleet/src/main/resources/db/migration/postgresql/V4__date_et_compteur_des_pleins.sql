-- SmartFleet : date et compteur des ravitaillements (version 4).
--
-- Un plein était daté de sa saisie, et le kilométrage demandé par le cahier
-- des charges (§5.5) n'était pas enregistré. Les pleins existants reçoivent
-- leur date de saisie, seule connue.
--
-- Rejouable comme les précédentes.

alter table fuel_entries add column if not exists fuel_date date;
update fuel_entries set fuel_date = created_at::date where fuel_date is null;
alter table fuel_entries alter column fuel_date set not null;

alter table fuel_entries add column if not exists km_reading integer;

create index if not exists idx_fuel_entries_mission on fuel_entries (mission_id);

alter table audit_events drop constraint if exists audit_events_event_type_check;
alter table audit_events add constraint audit_events_event_type_check check (event_type in (
    'MISSION_CREATED', 'MISSION_ASSIGNED', 'MISSION_CANCELLED', 'MISSION_STARTED', 'MISSION_RETURNED',
    'MISSION_VALIDATED', 'MISSION_SENT_TO_MAINTENANCE', 'MISSION_CONFLICT_REJECTED',
    'FUEL_RECORDED', 'FUEL_DELETED', 'EXPENSE_RECORDED', 'EXPENSE_DELETED', 'INSPECTION_RECORDED',
    'USER_CREATED', 'USER_DELETED', 'USER_DISABLED', 'USER_ENABLED',
    'PASSWORD_CHANGED', 'PASSWORD_RESET', 'VEHICLE_CREATED', 'VEHICLE_UPDATED',
    'VEHICLE_ARCHIVED', 'VEHICLE_RESTORED', 'VEHICLE_DELETED', 'DRIVER_CREATED',
    'LOGIN_SUCCESS', 'LOGIN_FAILED'));
