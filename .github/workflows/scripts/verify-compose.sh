#!/usr/bin/env bash
# Verify development Compose in its own project with random localhost ports.
set -euo pipefail

repo_dir=$(cd "$(dirname "$0")/../../.." && pwd)
cd "$repo_dir"
temp_dir=$(mktemp -d "${TMPDIR:-/tmp}/coursehub-compose.XXXXXX")
project="coursehub-test-$(basename "$temp_dir" | tr '[:upper:].' '[:lower:]-')"

compose() {
  docker compose --env-file /dev/null --project-name "$project" "$@"
}
cleanup() {
  compose --profile tools down --volumes --remove-orphans >/dev/null 2>&1 || true
  rmdir "$temp_dir"
}
trap cleanup EXIT

export POSTGRES_USER=coursehub POSTGRES_DB=coursehub_ci
export POSTGRES_PORT=0 PORT=0 FRONTEND_PORT=0
export POSTGRES_PASSWORD JWT_SECRET SEED_DEMO_PASSWORD
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 32)
SEED_DEMO_PASSWORD=$(openssl rand -hex 24)

compose up --detach --wait --wait-timeout 240
frontend_port=$(compose port frontend 5173 | sed -n 's/^127\.0\.0\.1://p')
test -n "$frontend_port"
base_url="http://127.0.0.1:$frontend_port"
curl --fail --silent --show-error --max-time 10 "$base_url/health" | \
  python3 -c 'import json, sys; assert json.load(sys.stdin)["database"] == "connected"'
test "$(curl --silent --output /dev/null --write-out '%{http_code}' --max-time 10 "$base_url/api/v1/unknown-route")" = "404"
curl --fail --silent --show-error --max-time 10 "$base_url/src/api/client.js" | \
  python3 -c 'import re, sys; source = sys.stdin.read(); assert re.search(r"\"VITE_API_BASE_URL\"\s*:\s*\"\"", source); assert "http://backend:8080" not in source'

compose --profile tools run --rm seed-demo
verify_demo_counts() {
  compose exec -T backend node -e '
    const { Pool } = require("pg");
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    (async () => {
      const { rows: [counts] } = await pool.query("SELECT (SELECT COUNT(*)::int FROM users) AS users, (SELECT COUNT(*)::int FROM submissions) AS submissions");
      if (counts.users !== 2 || counts.submissions !== 2) throw new Error("Demo data did not survive");
    })().catch(() => { process.exitCode = 1; }).finally(() => pool.end());
  '
}
verify_demo_counts
compose up --detach --force-recreate --wait --wait-timeout 240
verify_demo_counts
echo "Compose proxy, relative browser API URLs, demo profile and persistent volumes passed."
