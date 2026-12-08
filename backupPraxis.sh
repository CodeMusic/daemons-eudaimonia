#!/bin/bash
# E-11: PRAXIS's nightly backup, on roverbyteseer at 03:40 (launchd's ca.codemusic.praxis-backup): the tickets, and their private
# change history, whole and while the replica runs, kept 14 days in ~/backups/praxis. Only files this made are ever deleted.
set -euo pipefail
umask 077
from="${1:-$HOME/Projects/daemons-eudaimonia/data/praxis}" to="${2:-$HOME/backups/praxis}"
mkdir -p "$to"; chmod 700 "$to"
ts=$(date +%Y%m%d-%H%M%S)
for name in praxis history; do
  [ -f "$from/$name.sqlite" ] || { echo "$(date) FAILED: no $from/$name.sqlite" >&2; exit 1; }
  out="$to/nightly-$name-$ts.sqlite"
  trap 'rm -f "$out.tmp"* "$out.gz.tmp"' EXIT
  sqlite3 -cmd ".timeout 20000" "file:$from/$name.sqlite?mode=ro" ".backup '$out.tmp'"
  # read through, and not empty: a copy that cannot be read is not a backup
  [ "$(sqlite3 "$out.tmp" "PRAGMA journal_mode = DELETE; PRAGMA integrity_check; SELECT COUNT(*) > 0 FROM px_events")" = $'delete\nok\n1' ] \
    || { echo "$(date) FAILED: the copy of $name is not whole" >&2; exit 1; }
  gzip -c "$out.tmp" > "$out.gz.tmp"; gzip -t "$out.gz.tmp"; mv "$out.gz.tmp" "$out.gz"; rm -f "$out.tmp"*
  echo "$(date) ok $(du -h "$out.gz" | cut -f1) $out.gz"
done
# E-11: what the door knows (people, and whose key is whose, as hashes): once Redmine is retired it cannot be made again
if [ -f "$from/door.json" ]; then cp "$from/door.json" "$to/nightly-door-$ts.json"; fi
find "$to" -maxdepth 1 \( -name 'nightly-door-*.json' -o -name 'nightly-praxis-*.sqlite.gz' -o -name 'nightly-history-*.sqlite.gz' \) -type f -mtime +14 -delete
