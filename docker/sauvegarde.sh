#!/bin/sh
# Sauvegarde quotidienne de la base, lancée par le service `backup` du compose.
# Au démarrage, puis chaque heure : si aucune sauvegarde n'existe pour le jour,
# en faire une. Un échec est donc retenté l'heure suivante.
set -u
umask 077
DIR=/sauvegardes
KEEP="${BACKUP_KEEP_DAYS:-14}"

while true; do
  target="$DIR/smartfleet-$(date +%F).dump"
  if [ ! -f "$target" ]; then
    # Écrite à côté puis renommée : un fichier .dump est toujours complet.
    if pg_dump -Fc -f "$DIR/.en-cours" && pg_restore -l "$DIR/.en-cours" >/dev/null; then
      mv "$DIR/.en-cours" "$target"
      echo "$(date '+%F %T') sauvegarde faite : $(basename "$target")"
      # Le ménage ne suit qu'une sauvegarde réussie : si elles échouent, les
      # anciennes restent.
      find "$DIR" -name 'smartfleet-*.dump' -mtime "+$KEEP" -delete
    else
      rm -f "$DIR/.en-cours"
      echo "$(date '+%F %T') ECHEC de la sauvegarde, nouvel essai dans une heure" >&2
    fi
  fi
  sleep 3600
done
