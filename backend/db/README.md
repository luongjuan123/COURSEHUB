# Database, demo data and Docker verification — TV4

PostgreSQL 16 uses the four tables defined in `../../docs/api-contract.md`.
`init.sql` creates the schema; `seed.sql` fills missing demo weeks and assignments
without overwriting existing records. Docker runs these two files only when its
database volume is empty. Restarting a container does not apply SQL changes to
an existing volume.

## Run locally

From the repository root, copy the environment template locally and configure
your own values. Keep `.env` and credentials out of Git. Then run:

```bash
docker compose up -d --wait
curl --fail http://localhost:8080/health
curl --fail http://localhost:5173/health
```

The second URL verifies the Vite-to-backend proxy. Browser requests use relative
API paths. PostgreSQL and application ports are bound to localhost. If another
PostgreSQL server uses port 5432, choose a different `POSTGRES_PORT` locally.

Backend/frontend lockfiles remain owned by TV2/TV3. Until they supply lockfiles,
containers install the existing dependencies without writing a lockfile into the
shared checkout. Once present, containers use `npm ci`.

## Create demo accounts explicitly

Set `SEED_DEMO_PASSWORD` in your local environment or local `.env`, with at least
8 characters and at most 72 UTF-8 bytes. Do not use a personal password.

```bash
docker compose --profile tools run --rm seed-demo
```

This creates `instructor@coursehub.demo` (`INSTRUCTOR`), `student@coursehub.demo`
(`STUDENT`), and two URL submissions for the first two sample assignments. On a
fresh database, four assignments remain pending. The URLs use `example.com` and
are placeholders, not uploaded files. TV2 must implement the authentication and
submission APIs before the UI can exercise these flows.

The script hashes the password with bcrypt and never logs it. Rerunning preserves
existing account names, password hashes and submissions. A conflicting account
role or missing sample assignment aborts the transaction. This command does not
reset passwords and never runs automatically at application startup.

Outside Compose, supply `DATABASE_URL` and `SEED_DEMO_PASSWORD` through the
environment, install the existing backend dependencies, then run
`node db/seed-demo.cjs` from `backend/`.

## Verify with disposable containers

```bash
docker build -t coursehub-cloud:ci .
bash .github/workflows/scripts/verify-stack.sh coursehub-cloud:ci
bash .github/workflows/scripts/verify-compose.sh
```

The verification script creates its own isolated PostgreSQL 16 database,
production application container, runtime credentials and Docker network. It
checks schema constraints, seed reruns, preservation of user changes, bcrypt demo
accounts, two completed/four pending assignments, frontend serving, API routing,
non-root execution, container restarts, backup/restore and health status 503 when
the database is stopped. It cleans up its own containers and temporary backup.
It does not use your Compose database or read your local `.env`.

The Compose check uses another temporary project with random localhost ports.
It verifies the development proxy, relative API URLs in the browser, the demo
seed profile and named-volume persistence after container replacement. It also
cleans up only its own project and volumes.

`verify.sql` and `seed-demo.test.cjs` refuse databases without a `_ci` or `_test`
suffix. The JavaScript test also requires `COURSEHUB_DB_TEST=1`. Run them only
against disposable databases.

## Back up a local database and restore into a separate database

Use PostgreSQL 16 tools inside the database container, not an older host client.
From the repository root:

```bash
umask 077
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' > /private/tmp/coursehub-backup.dump
docker compose exec -T db sh -c 'createdb -U "$POSTGRES_USER" coursehub_restore_test'
docker compose exec -T db sh -c 'pg_restore --exit-on-error --no-owner --no-privileges -U "$POSTGRES_USER" -d coursehub_restore_test' < /private/tmp/coursehub-backup.dump
```

The restore command targets a separate database; it does not overwrite the
running application database. Check the restored rows before considering a
backup valid. Backups contain password hashes and user data: keep them outside
Git and do not upload them as public CI artifacts.

## Handoff

- A project owner can configure GCP directly using the self-service
  [deployment and operations guide](../../.github/workflows/GCP.md). It does not
  require waiting for TV1's Terraform; the guide distinguishes the Auth Proxy
  socket model from an actual private-IP network.
- The explicit `db-tools` Docker target and `operations.cjs` support Cloud DB
  initialization, snapshot backup and isolated restore. See that guide for IAM,
  secret references, action inputs and the live verification still required.
- TV2 supplies backend tests, its lockfile and working authentication/submission
  APIs. The database checks do not replace application tests.
- TV3 supplies its lockfile and verifies the UI on the running stack.
- TV5 records the command results and evidence in the shared README/report.
- A second member must run the production image on another machine; one local
  run or a workflow definition alone is not evidence of that requirement.
