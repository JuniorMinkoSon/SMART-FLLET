# API SmartFleet. Construite ici par docker compose, et par Render
# (render.yaml, rootDir: smartfleet) : aucun outil Java requis sur la machine.

# --------------------------------------------------------------------------
# Construction
# --------------------------------------------------------------------------
FROM maven:3.9.6-eclipse-temurin-21 AS builder
WORKDIR /app

# Dépendances d'abord : cette couche ne se refait que si le pom change, et une
# modification du code ne retélécharge pas les dépendances.
#
# Trois essais : sur une connexion lente ou instable, un téléchargement coupé
# en route faisait échouer toute la construction (constaté en recette). Chaque
# essai garde ce qui est déjà arrivé ; -U fait retenter les fichiers en échec,
# que Maven, sinon, ne redemande pas.
COPY pom.xml .
RUN for essai in 1 2 3; do \
        mvn -B -q -U dependency:go-offline && exit 0; \
        echo "Téléchargement des dépendances interrompu (essai $essai sur 3)"; \
    done; \
    exit 1

COPY src ./src
RUN mvn -B -q -DskipTests package

# --------------------------------------------------------------------------
# Exécution
# --------------------------------------------------------------------------
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

# Utilisateur sans privilège : une faille dans l'application ne donne pas la
# main sur le conteneur. Il possède /app, où la base H2 par défaut (./data) se
# crée quand aucune autre base n'est configurée.
RUN addgroup -S smartfleet && adduser -S -G smartfleet smartfleet \
    && chown smartfleet:smartfleet /app

COPY --from=builder /app/target/smartfleet-*.jar app.jar

USER smartfleet

# La JVM se règle sur la mémoire du conteneur et non sur celle de la machine.
# Render la remplace par sa propre valeur (render.yaml).
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75"

EXPOSE 9090
ENTRYPOINT ["java", "-jar", "app.jar"]
