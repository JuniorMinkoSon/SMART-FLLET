-- SmartFleet : schéma PostgreSQL de référence (version 1).
--
-- Jusqu'ici, Hibernate créait et complétait le schéma au démarrage (mode
-- update). Cette migration reprend exactement le schéma qu'il produit pour les
-- entités actuelles, puis Hibernate ne fait plus que le valider.
--
-- Elle s'applique à trois sortes de bases, et les amène toutes au même état :
--   - base vide : tout est créé ;
--   - base créée par la version en ligne (branche main, septembre 2026) : il
--     manque la table des dépenses, 14 colonnes d'engin et des valeurs dans les
--     listes permises (rôle DG, événements du journal) ;
--   - base créée par Hibernate avec le code actuel (pile Docker du module 7) :
--     rien ne change, sauf la réécriture à l'identique des listes permises.
-- D'où les « if not exists » : une base qui a déjà la table ou la colonne la
-- garde, avec ses données. Sur une base existante sans historique Flyway,
-- spring.flyway.baseline-version=0 fait jouer cette migration au lieu de la
-- sauter.
--
-- Les noms de contraintes et d'index sont ceux qu'Hibernate génère : une base
-- déjà créée par lui les porte, et PostgresSchemaMigrationTest compare le
-- résultat au schéma qu'Hibernate décrit.
--
-- Règle pour la suite : toute modification d'entité passe par une migration
-- V2, V3… ; une migration jouée ne se modifie plus.

-- Tables, dans l'ordre des clés étrangères ----------------------------------

create table if not exists users (
    id varchar(255) not null,
    created_at timestamp(6) not null,
    email varchar(255) not null,
    enabled boolean not null,
    name varchar(255),
    password varchar(255) not null,
    role varchar(255) not null,
    updated_at timestamp(6),
    constraint users_pkey primary key (id),
    constraint uk6dotkott2kjsp8vw4d0m25fb7 unique (email)
);

create table if not exists drivers (
    id varchar(255) not null,
    created_at timestamp(6) not null,
    email varchar(255) not null,
    license_expiry_date date,
    license_type varchar(255) not null,
    matricule varchar(255),
    name varchar(255) not null,
    phone varchar(255) not null,
    skills text,
    status varchar(255) not null,
    updated_at timestamp(6),
    vehicle_categories text,
    user_id varchar(255),
    constraint drivers_pkey primary key (id),
    constraint uk32lhw9hagdw3gimb6mji34knh unique (matricule),
    constraint ukojm6yjeacqc5cthc73k5twsnj unique (user_id),
    constraint ukre66mdta4hy6pxm2w1rqu08jv unique (email),
    constraint fkfscpnjt46gco44xh86l99rxh7 foreign key (user_id) references users (id)
);

create table if not exists vehicles (
    id varchar(255) not null,
    archive_reason varchar(255),
    archived_at timestamp(6),
    brand varchar(100),
    code varchar(255) not null,
    vehicle_condition varchar(255),
    contract_end_date date,
    contract_reference varchar(100),
    contract_start_date date,
    created_at timestamp(6) not null,
    current_km integer not null,
    engine_hours integer not null,
    exit_engine_hours integer,
    exit_km integer,
    fuel_level integer not null,
    fuel_paid_by varchar(20),
    initial_engine_hours integer,
    initial_km integer not null,
    license_plate varchar(255) not null,
    maintenance_paid_by varchar(20),
    manufacture_year integer,
    model varchar(100),
    name varchar(255),
    owner_company varchar(255),
    ownership varchar(20),
    rental_rate bigint,
    rental_rate_unit varchar(10),
    site varchar(255),
    status varchar(255) not null,
    type varchar(255) not null,
    updated_at timestamp(6),
    assigned_driver_id varchar(255),
    constraint vehicles_pkey primary key (id),
    constraint uk86ydbxy4idxhnwo2mu9r9sj0a unique (code),
    constraint uk9vovnbiegxevdhqfcwvp2g8pj unique (license_plate),
    constraint fkn3kqm0follq3x0r6duq0105yx foreign key (assigned_driver_id) references drivers (id)
);

-- Colonnes ajoutées aux engins depuis la version en ligne (modules 1 et 4).
-- Toutes acceptent l'absence de valeur : les engins existants les reçoivent vides.
alter table vehicles add column if not exists archive_reason varchar(255);
alter table vehicles add column if not exists archived_at timestamp(6);
alter table vehicles add column if not exists brand varchar(100);
alter table vehicles add column if not exists contract_reference varchar(100);
alter table vehicles add column if not exists contract_start_date date;
alter table vehicles add column if not exists exit_engine_hours integer;
alter table vehicles add column if not exists exit_km integer;
alter table vehicles add column if not exists fuel_paid_by varchar(20);
alter table vehicles add column if not exists initial_engine_hours integer;
alter table vehicles add column if not exists maintenance_paid_by varchar(20);
alter table vehicles add column if not exists manufacture_year integer;
alter table vehicles add column if not exists model varchar(100);
alter table vehicles add column if not exists rental_rate bigint;
alter table vehicles add column if not exists rental_rate_unit varchar(10);

create table if not exists missions (
    id varchar(255) not null,
    arrival_engine_hours integer,
    arrival_fuel integer,
    arrival_km integer,
    budget bigint not null,
    client varchar(255),
    code varchar(255) not null,
    created_at timestamp(6) not null,
    departure_engine_hours integer,
    departure_fuel integer,
    departure_km integer,
    end_date timestamp(6) not null,
    site varchar(255) not null,
    start_date timestamp(6) not null,
    status varchar(255) not null,
    updated_at timestamp(6),
    driver_id varchar(255) not null,
    vehicle_id varchar(255) not null,
    constraint missions_pkey primary key (id),
    constraint uk5x7d0wd7w5n9dwqw6yjpxyy3e unique (code),
    constraint fksv31toxihujddd84y3imrwpb9 foreign key (driver_id) references drivers (id),
    constraint fkp3bb6bwy4w63rlukfpmo0rfl3 foreign key (vehicle_id) references vehicles (id)
);

create table if not exists fuel_entries (
    id varchar(255) not null,
    cost integer not null,
    created_at timestamp(6) not null,
    quantity double precision not null,
    receipt_url varchar(255),
    station varchar(255),
    mission_id varchar(255) not null,
    constraint fuel_entries_pkey primary key (id),
    constraint fkgc4gkgo9yfyyeif1cooerygh foreign key (mission_id) references missions (id)
);

create table if not exists inspections (
    id varchar(255) not null,
    anomaly text,
    bodywork_ok boolean not null,
    brakes_ok boolean not null,
    created_at timestamp(6) not null,
    km_reading integer,
    lights_ok boolean not null,
    inspection_result varchar(20),
    inspection_type varchar(30) not null,
    tyres_ok boolean not null,
    inspector_id varchar(255),
    mission_id varchar(255),
    vehicle_id varchar(255) not null,
    constraint inspections_pkey primary key (id),
    constraint fkqkqo95y0pminpdauc8c5h0qmf foreign key (inspector_id) references users (id),
    constraint fk4l1xrpf4js7gv1jb2v31djrw0 foreign key (mission_id) references missions (id),
    constraint fklfc8sgfw636xmcre6gj9ra4pe foreign key (vehicle_id) references vehicles (id)
);

create table if not exists maintenances (
    id varchar(255) not null,
    completed_date date,
    cost integer,
    created_at timestamp(6) not null,
    description text not null,
    km_reading integer,
    notes text,
    provider varchar(255),
    scheduled_date date,
    status varchar(20) not null,
    maintenance_type varchar(30) not null,
    updated_at timestamp(6),
    created_by varchar(255),
    inspection_id varchar(255),
    vehicle_id varchar(255) not null,
    constraint maintenances_pkey primary key (id),
    constraint fkig213wnbwpn4bj6uih1htirv1 foreign key (created_by) references users (id),
    constraint fkqut5d8py43kadv9flmhfsuy36 foreign key (inspection_id) references inspections (id),
    constraint fktco4p0hdx2v19ou9740t2wy3u foreign key (vehicle_id) references vehicles (id)
);

create table if not exists expenses (
    id varchar(255) not null,
    amount bigint not null,
    category varchar(20) not null,
    created_at timestamp(6) not null,
    expense_date date not null,
    label varchar(255) not null,
    reference varchar(100),
    created_by varchar(255),
    mission_id varchar(255),
    vehicle_id varchar(255) not null,
    constraint expenses_pkey primary key (id),
    constraint fkko0thccfpwh1bj150j3d4kq7m foreign key (created_by) references users (id),
    constraint fkmnumtjeoit0rimjm7fqe33ii foreign key (mission_id) references missions (id),
    constraint fk5n5te603nt2t2hgs719qxhgqk foreign key (vehicle_id) references vehicles (id)
);

create table if not exists audit_events (
    id varchar(255) not null,
    actor_id varchar(255) not null,
    created_at timestamp(6) not null,
    details varchar(4000),
    entity_id varchar(255),
    entity_type varchar(255) not null,
    event_type varchar(50) not null,
    mission_id varchar(255),
    constraint audit_events_pkey primary key (id)
);

-- Index ----------------------------------------------------------------------

create index if not exists idx_expenses_date on expenses (expense_date);
create index if not exists idx_expenses_mission on expenses (mission_id);
create index if not exists idx_expenses_vehicle on expenses (vehicle_id);
create index if not exists idx_inspections_mission on inspections (mission_id);
create index if not exists idx_inspections_vehicle on inspections (vehicle_id);
create index if not exists idx_maintenances_status on maintenances (status);
create index if not exists idx_maintenances_vehicle on maintenances (vehicle_id);

-- Valeurs permises des colonnes d'énumération -------------------------------
-- Réécrites dans tous les cas : une base créée par une version antérieure ne
-- connaît pas les valeurs ajoutées depuis (rôle DG, six événements du journal).
-- Une valeur ajoutée à une énumération Java demande une nouvelle migration qui
-- réécrit sa contrainte ; PostgresSchemaMigrationTest échoue sinon.

alter table audit_events drop constraint if exists audit_events_event_type_check;
alter table audit_events add constraint audit_events_event_type_check check (event_type in (
    'MISSION_CREATED', 'MISSION_ASSIGNED', 'MISSION_STARTED', 'MISSION_RETURNED',
    'MISSION_VALIDATED', 'MISSION_SENT_TO_MAINTENANCE', 'MISSION_CONFLICT_REJECTED',
    'FUEL_RECORDED', 'EXPENSE_RECORDED', 'EXPENSE_DELETED', 'INSPECTION_RECORDED',
    'USER_CREATED', 'USER_DELETED', 'VEHICLE_CREATED', 'VEHICLE_UPDATED',
    'VEHICLE_ARCHIVED', 'VEHICLE_RESTORED', 'VEHICLE_DELETED', 'DRIVER_CREATED',
    'LOGIN_SUCCESS', 'LOGIN_FAILED'));

alter table drivers drop constraint if exists drivers_status_check;
alter table drivers add constraint drivers_status_check check (status in (
    'DISPONIBLE', 'RESERVE', 'EN_MISSION', 'INDISPONIBLE'));

alter table expenses drop constraint if exists expenses_category_check;
alter table expenses add constraint expenses_category_check check (category in (
    'PEAGE', 'LAVAGE', 'REPARATION', 'PIECES', 'LOCATION', 'AUTRE'));

alter table inspections drop constraint if exists inspections_inspection_result_check;
alter table inspections add constraint inspections_inspection_result_check check (inspection_result in (
    'OK', 'ATTENTION', 'CRITIQUE'));

alter table inspections drop constraint if exists inspections_inspection_type_check;
alter table inspections add constraint inspections_inspection_type_check check (inspection_type in (
    'AVANT_DEPART', 'APRES_MISSION', 'QUOTIDIEN', 'PERIODIQUE'));

alter table maintenances drop constraint if exists maintenances_maintenance_type_check;
alter table maintenances add constraint maintenances_maintenance_type_check check (maintenance_type in (
    'PREVENTIVE', 'CORRECTIVE', 'REGLEMENTAIRE'));

alter table maintenances drop constraint if exists maintenances_status_check;
alter table maintenances add constraint maintenances_status_check check (status in (
    'PLANIFIEE', 'EN_COURS', 'TERMINEE', 'ANNULEE'));

alter table missions drop constraint if exists missions_status_check;
alter table missions add constraint missions_status_check check (status in (
    'AFFECTEE', 'EN_COURS', 'CONTROLE', 'CLOTUREE'));

alter table users drop constraint if exists users_role_check;
alter table users add constraint users_role_check check (role in (
    'ADMIN', 'GESTIONNAIRE', 'CONDUCTEUR', 'DG'));

alter table vehicles drop constraint if exists vehicles_fuel_paid_by_check;
alter table vehicles add constraint vehicles_fuel_paid_by_check check (fuel_paid_by in (
    'ENTREPRISE', 'PRESTATAIRE'));

alter table vehicles drop constraint if exists vehicles_maintenance_paid_by_check;
alter table vehicles add constraint vehicles_maintenance_paid_by_check check (maintenance_paid_by in (
    'ENTREPRISE', 'PRESTATAIRE'));

alter table vehicles drop constraint if exists vehicles_ownership_check;
alter table vehicles add constraint vehicles_ownership_check check (ownership in (
    'INTERNE', 'EXTERNE'));

alter table vehicles drop constraint if exists vehicles_rental_rate_unit_check;
alter table vehicles add constraint vehicles_rental_rate_unit_check check (rental_rate_unit in (
    'JOUR', 'HEURE'));

alter table vehicles drop constraint if exists vehicles_status_check;
alter table vehicles add constraint vehicles_status_check check (status in (
    'DISPONIBLE', 'RESERVE', 'EN_MISSION', 'CONTROLE', 'MAINTENANCE', 'HORS_SERVICE'));

alter table vehicles drop constraint if exists vehicles_vehicle_condition_check;
alter table vehicles add constraint vehicles_vehicle_condition_check check (vehicle_condition in (
    'BON', 'MOYEN', 'MAUVAIS'));
