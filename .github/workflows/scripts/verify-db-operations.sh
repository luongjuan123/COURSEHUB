#!/usr/bin/env bash
# Run against a brand-new isolated DB; never load the user's local .env.
set -euo pipefail

image=${1:-coursehub-db-ops:ci}
repo_dir=$(cd "$(dirname "$0")/../../.." && pwd)
temp_dir=$(mktemp -d "${TMPDIR:-/tmp}/coursehub-db-ops.XXXXXX")
prefix="coursehub-test-$(basename "$temp_dir" | tr '[:upper:].' '[:lower:]-')"
network="$prefix-net"
database="$prefix-db"

cleanup() {
  docker rm -fv "$database" >/dev/null 2>&1 || true
  docker network rm "$network" >/dev/null 2>&1 || true
  rmdir "$temp_dir"
}
trap cleanup EXIT

export POSTGRES_USER=coursehub POSTGRES_DB=coursehub_operations_ci
export POSTGRES_PASSWORD
POSTGRES_PASSWORD=$(openssl rand -hex 24)
export DATABASE_URL="postgresql://$POSTGRES_USER:$POSTGRES_PASSWORD@db:5432/$POSTGRES_DB"
docker network create "$network" >/dev/null
docker run --detach --name "$database" --network "$network" --network-alias db \
  --env POSTGRES_USER --env POSTGRES_PASSWORD --env POSTGRES_DB postgres:16-alpine >/dev/null

ready=false
for _attempt in $(seq 1 60); do
  if docker exec "$database" pg_isready -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 1
done
test "$ready" = true

docker run --rm --network "$network" --env DATABASE_URL --env COURSEHUB_DB_TEST=1 \
  --mount "type=bind,src=$repo_dir/backend/db/operations.test.cjs,dst=/app/db/operations.test.cjs,readonly" \
  --entrypoint node "$image" --test db/operations.test.cjs
echo "Database initialization, snapshot backup, isolated restore and corruption checks passed."
