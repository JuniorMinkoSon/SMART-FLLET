-- SmartFleet : incidents, entretiens programmés, relevés de location, et
-- réunion des libellés en double (version 6).
--
-- Rejouable comme les précédentes.

create table if not exists maintenance_plans (
    id varchar(255) not null,
    every_hours integer,
    every_km integer,
    label varchar(100) not null,
    last_done_on date,
    last_hours integer not null,
    last_km integer not null,
    vehicle_id varchar(255) not null,
    constraint maintenance_plans_pkey primary key (id),
    constraint fk_maintenance_plans_vehicle foreign key (vehicle_id) references vehicles (id)
);
create index if not exists idx_maintenance_plans_vehicle on maintenance_plans (vehicle_id);

alter table maintenances add column if not exists plan_id varchar(255);
alter table maintenances drop constraint if exists fk_maintenances_plan;
alter table maintenances add constraint fk_maintenances_plan
    foreign key (plan_id) references maintenance_plans (id);

create table if not exists incidents (
    id varchar(255) not null,
    created_at timestamp(6) not null,
    description varchar(1000) not null,
    immobilized boolean not null,
    resolution varchar(1000),
    resolved_at timestamp(6),
    status varchar(20) not null,
    type varchar(20) not null,
    maintenance_id varchar(255),
    mission_id varchar(255),
    reported_by varchar(255),
    vehicle_id varchar(255) not null,
    constraint incidents_pkey primary key (id),
    constraint fk_incidents_maintenance foreign key (maintenance_id) references maintenances (id),
    constraint fk_incidents_mission foreign key (mission_id) references missions (id),
    constraint fk_incidents_user foreign key (reported_by) references users (id),
    constraint fk_incidents_vehicle foreign key (vehicle_id) references vehicles (id)
);
create index if not exists idx_incidents_vehicle on incidents (vehicle_id);
alter table incidents drop constraint if exists incidents_status_check;
alter table incidents add constraint incidents_status_check check (status in ('SIGNALE', 'EN_ATELIER', 'RESOLU'));
alter table incidents drop constraint if exists incidents_type_check;
alter table incidents add constraint incidents_type_check check (type in ('PANNE', 'ACCIDENT', 'VOL', 'AUTRE'));

-- Relevé de location : une dépense qui porte sa période. La contrainte arrête
-- un double envoi simultané.
alter table expenses add column if not exists rental_from date;
alter table expenses add column if not exists rental_to date;
alter table expenses add column if not exists rental_quantity integer;
alter table expenses drop constraint if exists uk_expenses_rental;
alter table expenses add constraint uk_expenses_rental unique (vehicle_id, rental_from);

-- Une seule orthographe par marque, prestataire, client et chantier : la plus
-- employée l'emporte. L'application applique ensuite la même règle à la saisie.
update vehicles set brand = 'Caterpillar' where lower(trim(brand)) = 'cat';

update vehicles t set brand = r.value
from (
    select distinct on (k) k, value
    from (select lower(regexp_replace(translate(value, 'àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ', 'aaaeeeeiioouuucAAAEEEEIIOOUUUC'), '[^[:alnum:]]', '', 'g')) as k, value, count(*) as n
          from (select brand as value from vehicles where brand is not null) s group by 1, 2) c
    where k <> ''
    order by k, n desc, value
) r
where lower(regexp_replace(translate(t.brand, 'àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ', 'aaaeeeeiioouuucAAAEEEEIIOOUUUC'), '[^[:alnum:]]', '', 'g')) = r.k and t.brand <> r.value;

update vehicles t set owner_company = r.value
from (
    select distinct on (k) k, value
    from (select lower(regexp_replace(translate(value, 'àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ', 'aaaeeeeiioouuucAAAEEEEIIOOUUUC'), '[^[:alnum:]]', '', 'g')) as k, value, count(*) as n
          from (select owner_company as value from vehicles where owner_company is not null) s group by 1, 2) c
    where k <> ''
    order by k, n desc, value
) r
where lower(regexp_replace(translate(t.owner_company, 'àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ', 'aaaeeeeiioouuucAAAEEEEIIOOUUUC'), '[^[:alnum:]]', '', 'g')) = r.k and t.owner_company <> r.value;

update missions t set client = r.value
from (
    select distinct on (k) k, value
    from (select lower(regexp_replace(translate(value, 'àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ', 'aaaeeeeiioouuucAAAEEEEIIOOUUUC'), '[^[:alnum:]]', '', 'g')) as k, value, count(*) as n
          from (select client as value from missions where client is not null) s group by 1, 2) c
    where k <> ''
    order by k, n desc, value
) r
where lower(regexp_replace(translate(t.client, 'àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ', 'aaaeeeeiioouuucAAAEEEEIIOOUUUC'), '[^[:alnum:]]', '', 'g')) = r.k and t.client <> r.value;

drop table if exists site_reference;
create temporary table site_reference as
select distinct on (k) k, value
from (select regexp_replace(lower(regexp_replace(translate(value, 'àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ', 'aaaeeeeiioouuucAAAEEEEIIOOUUUC'), '[^[:alnum:]]', '', 'g')), '^chantier(.+)$', '\1') as k, value, count(*) as n
      from (select site as value from missions union all select site from vehicles where site is not null) s
      group by 1, 2) c
where k <> ''
order by k, n desc, value;

update missions t set site = r.value from site_reference r
where regexp_replace(lower(regexp_replace(translate(t.site, 'àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ', 'aaaeeeeiioouuucAAAEEEEIIOOUUUC'), '[^[:alnum:]]', '', 'g')), '^chantier(.+)$', '\1') = r.k and t.site <> r.value;

update vehicles t set site = r.value from site_reference r
where regexp_replace(lower(regexp_replace(translate(t.site, 'àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ', 'aaaeeeeiioouuucAAAEEEEIIOOUUUC'), '[^[:alnum:]]', '', 'g')), '^chantier(.+)$', '\1') = r.k and t.site <> r.value;

drop table site_reference;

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
    'LOGIN_SUCCESS', 'LOGIN_FAILED'));
