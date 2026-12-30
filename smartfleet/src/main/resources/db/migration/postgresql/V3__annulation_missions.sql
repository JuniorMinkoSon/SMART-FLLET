-- SmartFleet : annulation des missions (version 3).
--
-- Une mission affectée peut être annulée avant son départ, avec un motif. Les
-- index servent les contrôles de chevauchement, faits à chaque réservation.
--
-- Rejouable comme V1 et V2.

alter table missions add column if not exists cancel_reason varchar(500);

alter table missions drop constraint if exists missions_status_check;
alter table missions add constraint missions_status_check check (status in (
    'AFFECTEE', 'EN_COURS', 'CONTROLE', 'CLOTUREE', 'ANNULEE'));

create index if not exists idx_missions_vehicle_period on missions (vehicle_id, start_date, end_date);
create index if not exists idx_missions_driver_period on missions (driver_id, start_date, end_date);

alter table audit_events drop constraint if exists audit_events_event_type_check;
alter table audit_events add constraint audit_events_event_type_check check (event_type in (
    'MISSION_CREATED', 'MISSION_ASSIGNED', 'MISSION_CANCELLED', 'MISSION_STARTED', 'MISSION_RETURNED',
    'MISSION_VALIDATED', 'MISSION_SENT_TO_MAINTENANCE', 'MISSION_CONFLICT_REJECTED',
    'FUEL_RECORDED', 'EXPENSE_RECORDED', 'EXPENSE_DELETED', 'INSPECTION_RECORDED',
    'USER_CREATED', 'USER_DELETED', 'USER_DISABLED', 'USER_ENABLED',
    'PASSWORD_CHANGED', 'PASSWORD_RESET', 'VEHICLE_CREATED', 'VEHICLE_UPDATED',
    'VEHICLE_ARCHIVED', 'VEHICLE_RESTORED', 'VEHICLE_DELETED', 'DRIVER_CREATED',
    'LOGIN_SUCCESS', 'LOGIN_FAILED'));
