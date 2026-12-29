-- SmartFleet : documents administratifs des engins (version 5).
--
-- Carte grise, assurance, visite technique, avec échéance et fichier joint. Le
-- contenu des fichiers est dans une table à part : lister les documents ne le
-- lit pas.
--
-- Rejouable comme les précédentes.

create table if not exists vehicle_documents (
    id varchar(255) not null,
    created_at timestamp(6) not null,
    expiry_date date,
    file_name varchar(255),
    file_size integer,
    file_type varchar(50),
    issue_date date,
    issuer varchar(100),
    label varchar(100),
    reference varchar(100),
    type varchar(30) not null,
    created_by varchar(255),
    vehicle_id varchar(255) not null,
    constraint vehicle_documents_pkey primary key (id),
    constraint fk_vehicle_documents_vehicle foreign key (vehicle_id) references vehicles (id),
    constraint fk_vehicle_documents_user foreign key (created_by) references users (id)
);

create index if not exists idx_vehicle_documents_vehicle on vehicle_documents (vehicle_id);

alter table vehicle_documents drop constraint if exists vehicle_documents_type_check;
alter table vehicle_documents add constraint vehicle_documents_type_check check (type in (
    'CARTE_GRISE', 'ASSURANCE', 'VISITE_TECHNIQUE', 'AUTRE'));

create table if not exists vehicle_document_files (
    document_id varchar(255) not null,
    content bytea not null,
    constraint vehicle_document_files_pkey primary key (document_id),
    constraint fk_vehicle_document_files_document foreign key (document_id) references vehicle_documents (id)
);

alter table audit_events drop constraint if exists audit_events_event_type_check;
alter table audit_events add constraint audit_events_event_type_check check (event_type in (
    'MISSION_CREATED', 'MISSION_ASSIGNED', 'MISSION_CANCELLED', 'MISSION_STARTED', 'MISSION_RETURNED',
    'MISSION_VALIDATED', 'MISSION_SENT_TO_MAINTENANCE', 'MISSION_CONFLICT_REJECTED',
    'FUEL_RECORDED', 'FUEL_DELETED', 'EXPENSE_RECORDED', 'EXPENSE_DELETED', 'INSPECTION_RECORDED',
    'DOCUMENT_ADDED', 'DOCUMENT_DELETED',
    'USER_CREATED', 'USER_DELETED', 'USER_DISABLED', 'USER_ENABLED',
    'PASSWORD_CHANGED', 'PASSWORD_RESET', 'VEHICLE_CREATED', 'VEHICLE_UPDATED',
    'VEHICLE_ARCHIVED', 'VEHICLE_RESTORED', 'VEHICLE_DELETED', 'DRIVER_CREATED',
    'LOGIN_SUCCESS', 'LOGIN_FAILED'));
