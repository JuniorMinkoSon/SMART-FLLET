package com.smartfleet.smartfleet.config;

import jakarta.persistence.EntityManagerFactory;
import lombok.RequiredArgsConstructor;
import org.hibernate.engine.spi.SessionFactoryImplementor;
import org.hibernate.metamodel.mapping.BasicValuedModelPart;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Remet à jour, sur PostgreSQL, les contraintes qui listent les valeurs permises
 * d'une colonne d'énumération.
 *
 * <p>Hibernate écrit ces contraintes en créant une table
 * ({@code role IN ('ADMIN', 'GESTIONNAIRE', 'CONDUCTEUR')}) et son mode
 * {@code update} ne les retouche jamais. Une base créée par une version
 * antérieure refuse donc toute valeur ajoutée depuis : le rôle DG, les
 * nouveaux événements du journal (modification d'engin, dépense…). Comme le
 * journal s'écrit dans la transaction de l'opération, c'est l'opération
 * entière qui échoue. Constaté en démarrant cette version sur une base créée
 * par la branche {@code main}, celle de l'hébergement en ligne.
 *
 * <p>Au démarrage, avant le chargement des données de démonstration, chaque
 * contrainte à laquelle il manque une valeur est remplacée par une contrainte
 * qui accepte les valeurs actuelles. Les valeurs qu'elle acceptait déjà sont
 * gardées : des lignes peuvent encore les porter, et la nouvelle contrainte
 * serait sinon refusée. Le remplacement se fait dans une transaction : s'il
 * échoue, l'ancienne contrainte reste en place.
 *
 * <p>Solution d'attente : des migrations versionnées la remplaceront
 * (point O24 de RAPPORT_TESTS.md).
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
@RequiredArgsConstructor
public class EnumCheckConstraintUpgrader implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(EnumCheckConstraintUpgrader.class);

    /** Une valeur dans la définition rendue par PostgreSQL : {@code 'ADMIN'::character varying}. */
    private static final Pattern VALUE = Pattern.compile("'((?:[^']|'')*)'::character varying");

    private final DataSource dataSource;
    private final EntityManagerFactory entityManagerFactory;

    record EnumColumn(String table, String column, List<String> values) {}

    @Override
    public void run(ApplicationArguments args) {
        try (Connection connection = dataSource.getConnection()) {
            if (!"PostgreSQL".equals(connection.getMetaData().getDatabaseProductName())) {
                return;
            }
            for (EnumColumn column : enumColumns()) {
                try {
                    upgrade(connection, column);
                } catch (SQLException ex) {
                    log.error("Contrainte de {}.{} non mise a jour : {}",
                        column.table(), column.column(), ex.getMessage());
                }
            }
        } catch (SQLException ex) {
            log.error("Verification des contraintes d'enumeration impossible : {}", ex.getMessage());
        }
    }

    /** Colonnes d'énumération de toutes les entités, d'après le modèle d'Hibernate. */
    private List<EnumColumn> enumColumns() {
        List<EnumColumn> columns = new ArrayList<>();
        entityManagerFactory.unwrap(SessionFactoryImplementor.class).getMappingMetamodel()
            .forEachEntityDescriptor(entity -> entity.forEachAttributeMapping(attribute -> {
                if (!(attribute instanceof BasicValuedModelPart basic)) {
                    return;
                }
                Class<?> type = basic.getJavaType().getJavaTypeClass();
                if (!type.isEnum()) {
                    return;
                }
                List<String> values = Arrays.stream(type.getEnumConstants())
                    .map(constant -> ((Enum<?>) constant).name())
                    .toList();
                columns.add(new EnumColumn(basic.getContainingTableExpression(),
                    basic.getSelectionExpression(), values));
            }));
        return columns;
    }

    private void upgrade(Connection connection, EnumColumn column) throws SQLException {
        String name = null;
        String definition = null;
        try (PreparedStatement query = connection.prepareStatement(
                "select conname, pg_get_constraintdef(oid) from pg_constraint "
                    + "where contype = 'c' and conrelid = to_regclass(?)")) {
            query.setString(1, column.table());
            try (ResultSet rows = query.executeQuery()) {
                while (rows.next()) {
                    if (concerns(rows.getString(2), column.column())) {
                        name = rows.getString(1);
                        definition = rows.getString(2);
                    }
                }
            }
        }
        if (name == null) {
            return;
        }
        List<String> allowed = allowedValues(definition, column.values());
        if (allowed.isEmpty()) {
            return;
        }
        String constraint = '"' + name.replace("\"", "\"\"") + '"';
        String list = String.join(", ", allowed.stream()
            .map(value -> "'" + value.replace("'", "''") + "'")
            .toList());
        boolean autoCommit = connection.getAutoCommit();
        connection.setAutoCommit(false);
        try (Statement statement = connection.createStatement()) {
            statement.execute("alter table " + column.table() + " drop constraint " + constraint);
            statement.execute("alter table " + column.table() + " add constraint " + constraint
                + " check (" + column.column() + " in (" + list + "))");
            connection.commit();
            log.info("Contrainte {} mise a jour : {}.{} accepte maintenant {}",
                name, column.table(), column.column(), allowed);
        } catch (SQLException ex) {
            connection.rollback();
            throw ex;
        } finally {
            connection.setAutoCommit(autoCommit);
        }
    }

    /** La contrainte porte-t-elle sur cette colonne ? */
    static boolean concerns(String definition, String column) {
        return definition.contains("(" + column + ")::text")
            || definition.contains("(\"" + column + "\")::text");
    }

    /**
     * Valeurs que la contrainte doit accepter, ou liste vide si elle accepte
     * déjà toutes celles de l'énumération (ou si elle ne liste pas de textes).
     */
    static List<String> allowedValues(String definition, List<String> enumValues) {
        Set<String> current = new LinkedHashSet<>();
        Matcher matcher = VALUE.matcher(definition);
        while (matcher.find()) {
            current.add(matcher.group(1).replace("''", "'"));
        }
        if (current.isEmpty() || current.containsAll(enumValues)) {
            return List.of();
        }
        Set<String> allowed = new LinkedHashSet<>(enumValues);
        allowed.addAll(current);
        return List.copyOf(allowed);
    }
}
