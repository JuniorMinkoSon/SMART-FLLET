package com.smartfleet.smartfleet.schema;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.Environment;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

import javax.sql.DataSource;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Schéma PostgreSQL versionné : les migrations Flyway, et non plus Hibernate,
 * construisent la base ; Hibernate la valide seulement.
 *
 * <p>L'application démarre ici avec son vrai profil {@code postgres} sur un
 * PostgreSQL 16 jetable : Flyway, validation par Hibernate et jeu d'essai
 * compris. Au même démarrage, Hibernate écrit dans un fichier le schéma que
 * décrivent les entités ; c'est la référence. Chaque test amène une base à
 * la dernière version par les migrations et la compare à cette référence :
 * colonnes (type, longueur, nullité), contraintes (clés, unicité, valeurs
 * permises) et index. Une entité modifiée sans migration fait donc échouer
 * ces tests, même là où la validation d'Hibernate ne voit rien (valeur
 * d'énumération ajoutée, contrainte d'unicité, index).
 *
 * <p>Sans Docker sur le poste, la classe est ignorée.
 */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest
@ActiveProfiles("postgres")
class PostgresSchemaMigrationTest {

    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:16-alpine");

    /** Schéma décrit par les entités, écrit par Hibernate au démarrage. */
    private static final Path ENTITY_SCHEMA = createTempFile();

    private static final String HISTORY = "flyway_schema_history";

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("POSTGRES_HOST", POSTGRES::getHost);
        registry.add("POSTGRES_PORT", () -> POSTGRES.getMappedPort(5432));
        registry.add("POSTGRES_DB", POSTGRES::getDatabaseName);
        registry.add("POSTGRES_USER", POSTGRES::getUsername);
        registry.add("POSTGRES_PASSWORD", POSTGRES::getPassword);
        String jpa = "spring.jpa.properties.";
        registry.add(jpa + "jakarta.persistence.schema-generation.scripts.action", () -> "create");
        registry.add(jpa + "jakarta.persistence.schema-generation.scripts.create-target", ENTITY_SCHEMA::toString);
        registry.add(jpa + "hibernate.hbm2ddl.delimiter", () -> ";");
        registry.add(jpa + "hibernate.hbm2ddl.schema-generation.script.append", () -> "false");
    }

    @Autowired
    private DataSource applicationDataSource;

    @Autowired
    private Environment environment;

    @Test
    void migrationsBuildTheSchemaTheEntitiesDescribe() {
        assertThat(snapshot(applicationDataSource)).containsExactlyElementsOf(referenceSnapshot());
        assertThat(appliedVersions(applicationDataSource)).containsExactly("1", "2", "3", "4", "5", "6", "7");
    }

    @Test
    void theApplicationWritesOnTheMigratedSchema() {
        JdbcTemplate jdbc = new JdbcTemplate(applicationDataSource);
        // Jeu d'essai inséré au démarrage, compte DG compris.
        assertThat(jdbc.queryForObject("select count(*) from users", Integer.class)).isEqualTo(8);
        assertThat(jdbc.queryForObject("select count(*) from users where role = 'DG'", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from vehicles", Integer.class)).isEqualTo(8);
    }

    /**
     * La base de la version en ligne : créée par Hibernate depuis la branche
     * main, avec son jeu d'essai et une mission clôturée.
     */
    @Test
    void upgradesTheDatabaseOfTheOnlineVersion() throws SQLException {
        DataSource legacy = newDatabase("legacy");
        runScript(legacy, new ClassPathResource("db/legacy/main-2026-09.sql"));

        migrate(legacy);

        assertThat(snapshot(legacy)).containsExactlyElementsOf(referenceSnapshot());
        assertThat(appliedVersions(legacy)).containsExactly("0", "1", "2", "3", "4", "5", "6", "7");
        JdbcTemplate jdbc = new JdbcTemplate(legacy);
        for (String[] table : new String[][] {{"users", "7"}, {"drivers", "5"}, {"vehicles", "8"},
                {"missions", "1"}, {"fuel_entries", "1"}, {"inspections", "2"},
                {"maintenances", "1"}, {"audit_events", "2"}, {"expenses", "0"}}) {
            assertThat(jdbc.queryForObject("select count(*) from " + table[0], Integer.class))
                .as("lignes de %s", table[0]).isEqualTo(Integer.parseInt(table[1]));
        }
        // V6 est rejouable, et réunit les orthographes d'une même valeur.
        jdbc.update("update vehicles set brand = 'CAT' where code = (select min(code) from vehicles)");
        jdbc.update("update vehicles set brand = 'caterpillar' where code = (select max(code) from vehicles)");
        jdbc.update("update vehicles set brand = 'Caterpillar' where code not in "
            + "((select min(code) from vehicles), (select max(code) from vehicles))");
        jdbc.update("update vehicles set site = 'Chantier Yopougon'");
        jdbc.update("update vehicles set site = 'yopougon ' where code = (select min(code) from vehicles)");
        runScript(legacy, new ClassPathResource("db/migration/postgresql/V6__phase_2_et_doublons.sql"));
        assertThat(jdbc.queryForList("select distinct brand from vehicles", String.class)).containsExactly("Caterpillar");
        assertThat(jdbc.queryForList("select distinct site from vehicles", String.class))
            .containsExactly("Chantier Yopougon");
        // Valeurs que cette base refusait (RAPPORT_TESTS.md, module 7, I15).
        jdbc.update("insert into users (id, created_at, email, enabled, name, password, role) "
            + "values ('dg-1', now(), 'dg@exemple.ci', true, 'Direction', 'x', 'DG')");
        jdbc.update("insert into audit_events (id, actor_id, created_at, entity_type, event_type) "
            + "values ('audit-1', 'dg-1', now(), 'VEHICLE', 'VEHICLE_UPDATED')");
    }

    /** Une base de la pile Docker du module 7 : créée par Hibernate avec le code actuel. */
    @Test
    void adoptsADatabaseCreatedByHibernate() throws SQLException {
        DataSource hibernate = newDatabase("hibernate_created");
        runScript(hibernate, new FileSystemResource(ENTITY_SCHEMA));

        migrate(hibernate);

        assertThat(snapshot(hibernate)).containsExactlyElementsOf(referenceSnapshot());
        assertThat(appliedVersions(hibernate)).containsExactly("0", "1", "2", "3", "4", "5", "6", "7");
    }

    // ----------------------------------------------------------------------

    private static List<String> reference;

    private List<String> referenceSnapshot() {
        if (reference == null) {
            try {
                DataSource database = newDatabase("entity_reference");
                runScript(database, new FileSystemResource(ENTITY_SCHEMA));
                reference = snapshot(database);
            } catch (SQLException ex) {
                throw new IllegalStateException(ex);
            }
        }
        assertThat(reference).as("schéma de référence").isNotEmpty();
        return reference;
    }

    /** Flyway réglé comme l'application (application-postgres.yml). */
    private void migrate(DataSource database) {
        Flyway.configure()
            .dataSource(database)
            .locations(environment.getRequiredProperty("spring.flyway.locations"))
            .baselineOnMigrate(environment.getRequiredProperty("spring.flyway.baseline-on-migrate", Boolean.class))
            .baselineVersion(environment.getRequiredProperty("spring.flyway.baseline-version"))
            .load()
            .migrate();
    }

    private List<String> appliedVersions(DataSource database) {
        MigrationInfo[] applied = Flyway.configure()
            .dataSource(database)
            .locations(environment.getRequiredProperty("spring.flyway.locations"))
            .load().info().applied();
        return Arrays.stream(applied).map(info -> info.getVersion().getVersion()).toList();
    }

    /**
     * Colonnes, contraintes et index de la base, hors historique Flyway, triés.
     *
     * <p>Les contraintes d'unicité sont comparées sans leur nom : Hibernate les
     * nomme {@code uk…} quand il crée la base, mais laisse PostgreSQL les nommer
     * ({@code …_key}) dans le script qui sert de référence. Les bases en service
     * portent les noms {@code uk…}, que la migration reprend. Les index qui
     * portent une clé primaire ou une unicité sont couverts par la contrainte.
     */
    private static List<String> snapshot(DataSource database) {
        return new JdbcTemplate(database).queryForList("""
            select 'colonne ' || table_name || '.' || column_name || ' ' || data_type
                || coalesce('(' || character_maximum_length || ')', '')
                || coalesce(' p' || datetime_precision, '')
                || case when is_nullable = 'NO' then ' not null' else '' end
                || coalesce(' default ' || column_default, '')
              from information_schema.columns
             where table_schema = 'public' and table_name <> ?
            union all
            select 'contrainte ' || conrelid::regclass::text || ' '
                || case when contype = 'u' then '' else conname || ' ' end
                || pg_get_constraintdef(oid)
              from pg_constraint
             where connamespace = 'public'::regnamespace and conrelid::regclass::text <> ?
            union all
            select 'index ' || indexdef
              from pg_indexes
             where schemaname = 'public' and tablename <> ?
               and indexname not in (select conname from pg_constraint where contype in ('p', 'u'))
            order by 1
            """, String.class, HISTORY, HISTORY, HISTORY);
    }

    private static DataSource newDatabase(String name) {
        new JdbcTemplate(dataSource(POSTGRES.getDatabaseName())).execute("create database " + name);
        return dataSource(name);
    }

    private static DataSource dataSource(String database) {
        return new DriverManagerDataSource("jdbc:postgresql://" + POSTGRES.getHost() + ":"
            + POSTGRES.getMappedPort(5432) + "/" + database, POSTGRES.getUsername(), POSTGRES.getPassword());
    }

    private static void runScript(DataSource database, org.springframework.core.io.Resource script)
            throws SQLException {
        try (Connection connection = database.getConnection()) {
            ScriptUtils.executeSqlScript(connection, script);
        }
    }

    private static Path createTempFile() {
        try {
            Path file = Files.createTempFile("smartfleet-entites-", ".sql");
            file.toFile().deleteOnExit();
            return file;
        } catch (IOException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
