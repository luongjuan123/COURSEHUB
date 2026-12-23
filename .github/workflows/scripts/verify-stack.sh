#!/usr/bin/env bash
# Build separately, then run: bash .github/workflows/scripts/verify-stack.sh IMAGE
# Creates and removes only its own isolated containers, network and temp files.
set -euo pipefail

image=${1:-coursehub-cloud:ci}
repo_dir=$(cd "$(dirname "$0")/../../.." && pwd)
temp_dir=$(mktemp -d "${TMPDIR:-/tmp}/coursehub-verify.XXXXXX")
prefix="coursehub-verify-$(basename "$temp_dir" | tr '[:upper:].' '[:lower:]-')"
db_container="$prefix-db"
app_container="$prefix-app"
network="$prefix-net"

cleanup() {
  docker rm -fv "$app_container" "$db_container" >/dev/null 2>&1 || true
  docker network rm "$network" >/dev/null 2>&1 || true
  rm -f "$temp_dir/database.dump" "$temp_dir/before" "$temp_dir/after"
  rmdir "$temp_dir"
}
trap cleanup EXIT

# Runtime-only credentials for disposable test containers; never print them.
export POSTGRES_USER=coursehub
export POSTGRES_DB=coursehub_ci
export POSTGRES_PASSWORD
export JWT_SECRET
export SEED_DEMO_PASSWORD
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 32)
SEED_DEMO_PASSWORD=$(openssl rand -hex 24)
export DATABASE_URL="postgresql://$POSTGRES_USER:$POSTGRES_PASSWORD@db:5432/$POSTGRES_DB"

docker network create "$network" >/dev/null
docker run --detach --name "$db_container" --network "$network" --network-alias db \
  --env POSTGRES_USER --env POSTGRES_PASSWORD --env POSTGRES_DB \
  --mount "type=bind,src=$repo_dir/backend/db/init.sql,dst=/docker-entrypoint-initdb.d/01-init.sql,readonly" \
  --mount "type=bind,src=$repo_dir/backend/db/seed.sql,dst=/docker-entrypoint-initdb.d/02-seed.sql,readonly" \
  postgres:16-alpine >/dev/null

wait_for_db() {
  for _attempt in $(seq 1 60); do
    # Use TCP to wait for the final server, after entrypoint init scripts finish.
    if docker exec "$db_container" pg_isready -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  echo "PostgreSQL did not become ready within 60 attempts." >&2
  return 1
}
wait_for_db
docker exec -i "$db_container" psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  < "$repo_dir/backend/db/verify.sql"

docker run --detach --name "$app_container" --network "$network" \
  --env DATABASE_URL --env JWT_SECRET --env NODE_ENV=production --env PORT=8080 \
  --publish 127.0.0.1::8080 "$image" >/dev/null
wait_for_health() {
  local port
  # Docker may allocate a new ephemeral host port when a container restarts.
  port=$(docker port "$app_container" 8080/tcp | sed -n 's/^127\.0\.0\.1://p')
  test -n "$port"
  base_url="http://127.0.0.1:$port"
  for _attempt in $(seq 1 60); do
    if curl --fail --silent --max-time 5 "$base_url/health" >/dev/null; then
      return 0
    fi
    sleep 1
  done
  echo "Application health check did not pass within 60 attempts." >&2
  return 1
}
wait_for_health
test "$(docker exec "$app_container" id -u)" != "0"
curl --fail --silent --show-error --max-time 10 "$base_url/health" | \
  python3 -c 'import json, sys; data = json.load(sys.stdin); assert data["status"] == "ok" and data["database"] == "connected"'
curl --fail --silent --show-error --max-time 10 "$base_url/" | grep -q '<div id="root">'
curl --fail --silent --show-error --max-time 10 "$base_url/assignments" | grep -q '<div id="root">'
script_asset=$(curl --fail --silent --show-error --max-time 10 "$base_url/" | \
  python3 -c 'import re, sys; print(re.search(r"<script[^>]+src=\"(/assets/[^\"]+)\"", sys.stdin.read()).group(1))')
curl --fail --silent --show-error --max-time 10 "$base_url$script_asset" --output /dev/null
test "$(curl --silent --output /dev/null --write-out '%{http_code}' --max-time 10 "$base_url/api/v1/unknown-route")" = "404"

# Inject the test into this disposable container, not the production image.
docker cp "$repo_dir/backend/db/seed-demo.test.cjs" "$app_container:/app/db/seed-demo.test.cjs"
docker exec --env COURSEHUB_DB_TEST=1 "$app_container" node --test db/seed-demo.test.cjs
echo "Schema, seeds, demo accounts, static frontend, API routing and non-root checks passed."

snapshot_database() {
  local database=$1
  local table
  for table in courses users syllabus_weeks assignments submissions; do
    docker exec "$db_container" psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$database" -Atc \
      "SELECT '$table', COUNT(*), md5(COALESCE(jsonb_agg(to_jsonb(t) ORDER BY id)::text, '[]')) FROM $table t;"
  done
  docker exec "$db_container" psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$database" -Atc \
    "SELECT sequencename, last_value FROM pg_sequences WHERE schemaname = 'public' ORDER BY sequencename;"
}

snapshot_database "$POSTGRES_DB" > "$temp_dir/before"
docker restart "$app_container" >/dev/null
wait_for_health
docker restart "$db_container" >/dev/null
wait_for_db
wait_for_health
snapshot_database "$POSTGRES_DB" > "$temp_dir/after"
diff -u "$temp_dir/before" "$temp_dir/after"
echo "Data survived application and database container restarts."

# Use the same PostgreSQL 16 tools for both backup and restore; no host pg client.
docker exec "$db_container" pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom \
  > "$temp_dir/database.dump"
docker exec "$db_container" createdb -U "$POSTGRES_USER" coursehub_restore_ci
docker exec -i "$db_container" pg_restore --exit-on-error --no-owner --no-privileges \
  -U "$POSTGRES_USER" -d coursehub_restore_ci < "$temp_dir/database.dump"
snapshot_database coursehub_restore_ci > "$temp_dir/after"
diff -u "$temp_dir/before" "$temp_dir/after"
echo "PostgreSQL 16 backup/restore preserved all four tables."

docker stop "$db_container" >/dev/null
test "$(curl --silent --output /dev/null --write-out '%{http_code}' --max-time 15 "$base_url/health")" = "503"
echo "Health endpoint returns 503 when PostgreSQL is unavailable."
