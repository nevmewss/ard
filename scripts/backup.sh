#!/usr/bin/env bash
# Nightly database dump on the VPS, run by /etc/cron.d/limans-backup that the release installs.
# Keeps the newest dumps in /opt/sixnine/limans/backups.
set -euo pipefail

REMOTE=/opt/sixnine/limans
KEEP=14

mkdir -p "$REMOTE/backups"
chmod 700 "$REMOTE/backups"

file="$REMOTE/backups/limans-$(date -u +%Y-%m-%d-%H%M).sql.gz"
cd "$REMOTE"
docker compose -f compose.prod.yml exec -T db \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner' | gzip >"$file"
chmod 600 "$file"

ls -1t "$REMOTE"/backups/limans-*.sql.gz | tail -n +$((KEEP + 1)) | xargs -r rm --

