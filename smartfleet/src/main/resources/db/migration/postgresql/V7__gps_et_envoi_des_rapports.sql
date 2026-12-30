-- SmartFleet : suivi GPS et envoi automatique des rapports (version 7).
--
-- Rejouable comme les précédentes.

create table if not exists gps_trackers (
    id varchar(255) not null,
    device_id varchar(100) not null,
    last_at timestamp(6) with time zone,
    last_latitude float(53),
    last_longitude float(53),
    last_speed float(53),
    zone_latitude float(53),
    zone_longitude float(53),
    zone_radius integer,
    vehicle_id varchar(255) not null,
    constraint gps_trackers_pkey primary key (id),
    constraint gps_trackers_vehicle_key unique (vehicle_id),
    constraint gps_trackers_device_key unique (device_id),
    constraint fk_gps_trackers_vehicle foreign key (vehicle_id) references vehicles (id)
);

create table if not exists gps_positions (
    id varchar(255) not null,
    latitude float(53) not null,
    longitude float(53) not null,
    recorded_at timestamp(6) with time zone not null,
    speed float(53) not null,
    vehicle_id varchar(255) not null,
    constraint gps_positions_pkey primary key (id),
    constraint gps_positions_vehicle_time_key unique (vehicle_id, recorded_at),
    constraint fk_gps_positions_vehicle foreign key (vehicle_id) references vehicles (id)
);

create table if not exists report_schedules (
    id varchar(255) not null,
    enabled boolean not null,
    frequency varchar(20) not null,
    last_error varchar(500),
    last_period_end date,
    last_sent_at timestamp(6),
    recipients varchar(1000) not null,
    constraint report_schedules_pkey primary key (id),
    constraint report_schedules_frequency_check check (frequency in ('HEBDOMADAIRE', 'MENSUEL'))
);

alter table audit_events drop constraint if exists audit_events_event_type_check;
alter table audit_events add constraint audit_events_event_type_check check (event_type in (
    'MISSION_CREATED', 'MISSION_ASSIGNED', 'MISSION_CANCELLED', 'MISSION_STARTED', 'MISSION_RETURNED',
    'MISSION_VALIDATED', 'MISSION_SENT_TO_MAINTENANCE', 'MISSION_CONFLICT_REJECTED',
    'FUEL_RECORDED', 'FUEL_DELETED', 'EXPENSE_RECORDED', 'EXPENSE_DELETED', 'INSPECTION_RECORDED',
    'INCIDENT_REPORTED', 'INCIDENT_SENT_TO_WORKSHOP', 'INCIDENT_RESOLVED',
    'MAINTENANCE_PLAN_ADDED', 'MAINTENANCE_PLAN_DELETED', 'DOCUMENT_ADDED', 'DOCUMENT_DELETED',
    'USER_CREATED', 'USER_DELETED', 'USER_DISABLED', 'USER_ENABLED',
    'PASSWORD_CHANGED', 'PASSWORD_RESET', 'VEHICLE_CREATED', 'VEHICLE_UPDATED',
    'VEHICLE_ARCHIVED', 'VEHICLE_RESTORED', 'VEHICLE_DELETED', 'DRIVER_CREATED',
    'GPS_CHANGED', 'REPORT_SCHEDULE_CHANGED',
    'LOGIN_SUCCESS', 'LOGIN_FAILED'));
