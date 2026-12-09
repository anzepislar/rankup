#!/bin/sh
# Backs up the production database (schema + data) to ~/rankup-backups/<date>-*.sql.
# Run before every database change and at least weekly:  sh scripts/backup.sh
# The data file holds user emails and password hashes: keep it out of git and off shared drives.
set -e
cd "$(dirname "$0")/.."
export PATH="$HOME/.docker/bin:$PATH"

if ! docker info >/dev/null 2>&1; then
  echo "Starting Docker Desktop..."
  open -a Docker
  until docker info >/dev/null 2>&1; do sleep 2; done
fi

dir="$HOME/rankup-backups"
stamp="$(date +%F-%H%M)"
mkdir -p "$dir"

npx supabase db dump --remote -f "$dir/$stamp-schema.sql" </dev/null
npx supabase db dump --remote --data-only -f "$dir/$stamp-data.sql" </dev/null
chmod 600 "$dir/$stamp-data.sql"

echo "Backed up to $dir/$stamp-schema.sql and $dir/$stamp-data.sql"
