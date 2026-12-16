# TV4 — GCP deployment and database operations

This is a self-service path: a project owner can configure it without waiting
for another team member's Terraform. It also works with an existing compatible
Cloud Run service. Application APIs and UI remain owned by TV2/TV3.

**Current delivery:** code and local integration checks. A skipped deployment
workflow is not evidence of a live deployment. No Cloud resource is created by
the PR or CI database tests. Cloud operations require explicit configuration.

## 1. Prepare a dedicated project

Use your own authorized GCP account. Verify trial/credit eligibility, the expiry
date and a Singapore cost estimate before provisioning. Configure billing
alerts. Cloud SQL, storage, build artifacts and network usage can have charges;
this architecture is not an indefinitely free hosting plan.

The owner prepares these resources in `asia-southeast1`:

1. Enable Cloud Run, Artifact Registry, Cloud SQL Admin, Secret Manager, IAM,
   IAM Service Account Credentials, Security Token Service and Storage APIs.
2. Create the Docker Artifact Registry repository `coursehub`.
3. Create Cloud SQL PostgreSQL 16, a `coursehub` database and the needed DB users.
   Start with a small single-zone configuration appropriate for a class demo.
4. Create **two private buckets** with public access prevention and uniform
   access: submissions and database backups. Set a backup retention/lifecycle
   suitable for the grading window. Never put DB backups in the submissions bucket.
5. Create the service accounts below and the Secret Manager entries below.
6. Configure GitHub Workload Identity Federation (WIF).

The built-in socket integration used here is Cloud SQL Auth Proxy over the
instance's public IP, with TLS/IAM and no public authorized networks. It is
**not a private-IP/VPC design**. If the course requires private IP specifically,
resolve the networking design before using this bootstrap; do not mark that
requirement complete based on an Auth Proxy connection alone.

If using Terraform-managed resources, use `deploy` for an existing service;
`bootstrap` refuses to overwrite it. Agree which system owns image/traffic
changes so a later Terraform apply does not revert an application release.

### Identities and permissions

| Identity | Purpose and required permissions |
| --- | --- |
| Deployer | Artifact Registry Writer on the one repository; Cloud Run Developer for releases/jobs; permission to execute the DB job; Service Account User on only the runtime and DB operations SAs. The one-time public-service bootstrap also needs Cloud Run Admin/setIamPolicy permissions. Reduce these after setup. |
| Runtime | Cloud SQL Client; Secret Accessor on only the app DB URL and JWT secrets; object permissions on only the submissions bucket; normal runtime logging. No backup-bucket access. |
| DB operations | Cloud SQL Client; Secret Accessor on only its DB URL and demo password; Object Creator, Object Viewer and `storage.buckets.get` (e.g. Legacy Bucket Reader) on only the backup bucket. No submissions or JWT access. |

The DB operations connection needs schema permissions, read access for backup,
and `CREATEDB` for isolated restore testing. Keep that connection separate from
the application's DB identity. Do not grant the application DB user `CREATEDB`
just to make restore tests pass.

Create the app DB role before initialization. The initializer grants it schema
usage, CRUD on the four application tables and usage/select on their sequences;
it does not grant `CREATEDB`. The maintenance identity must own newly created
objects or have grant options on existing ones. `GCP_APP_DB_USER` must match the
username in the application DB URL secret.

### Secrets

Create these through Secret Manager using private values, never Git/chat:

- Application `DATABASE_URL`.
- Operations `DATABASE_URL` (a maintenance identity with the permissions above).
- `JWT_SECRET`.
- `SEED_DEMO_PASSWORD` (8+ characters, at most 72 UTF-8 bytes).

For the socket model, a placeholder URI has this shape:

```text
postgresql://USER:URL_ENCODED_PASSWORD@localhost/coursehub?host=/cloudsql/PROJECT:REGION:INSTANCE
```

The DB runner also understands the empty-host PostgreSQL URI form. The workflow
passes secret **references** to Cloud Run; it does not fetch payloads into GitHub.
Use a PostgreSQL URI compatible with the backend's `pg` driver and test it before
calling the environment ready. Keep a coherent secret version during rollback;
rolling back an image does not undo password rotation or database changes.

### GitHub WIF

Create a workload identity pool/provider for issuer
`https://token.actions.githubusercontent.com`, map `google.subject`,
`attribute.repository_id` and `attribute.repository_owner_id`, and restrict its
attribute condition to the numeric repository ID, numeric owner ID and
`assertion.ref == 'refs/heads/main'`.

Bind only that repository principal to `roles/iam.workloadIdentityUser` on the
deployer SA. No service-account JSON key is needed. Follow the [GCP deployment
pipeline guide](https://cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines)
and [auth action setup](https://github.com/google-github-actions/auth).

The service account IDs must belong to the configured project. The workflow
uses OIDC only on main and never authenticates an untrusted PR checkout.

## 2. Configure GitHub Actions variables

A user with repository Actions-variable permissions supplies the following
non-secret configuration. This step can be done by the project/repository owner
directly; it does not require changing another member's source files.

| Variable | Value / use |
| --- | --- |
| `GCP_DEPLOY_ENABLED` | Keep unset until setup is complete; set to `true` to enable Cloud operations. |
| `GCP_PROJECT_ID` | Dedicated project ID. |
| `GCP_REGION` | `asia-southeast1` by default. |
| `GCP_ARTIFACT_REPOSITORY` | `coursehub` by default. |
| `GCP_CLOUD_RUN_SERVICE` | `coursehub-cloud` by default. |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | Full `projects/NUMBER/locations/global/workloadIdentityPools/POOL/providers/PROVIDER` name. |
| `GCP_DEPLOY_SERVICE_ACCOUNT` | Deployer SA email. |
| `GCP_RUNTIME_SERVICE_ACCOUNT` | Application runtime SA email; required for bootstrap. |
| `GCP_DB_OPERATIONS_SERVICE_ACCOUNT` | Maintenance job SA email. |
| `GCP_CLOUD_SQL_CONNECTION_NAME` | `PROJECT:REGION:INSTANCE`. |
| `GCP_DATABASE_URL_SECRET` | App DB URL secret ID, not its value. |
| `GCP_APP_DB_USER` | Existing app DB role; defaults to `coursehub`. Must match the app DB URL user. |
| `GCP_DB_OPERATIONS_URL_SECRET` | Maintenance DB URL secret ID. |
| `GCP_JWT_SECRET` | JWT secret ID. |
| `GCP_SEED_PASSWORD_SECRET` | Demo password secret ID. |
| `GCP_STORAGE_BUCKET` | Private submissions bucket. |
| `GCP_BACKUP_BUCKET` | Different private DB backup bucket. |

`check` fails before authentication for missing/invalid configuration. Actual
permissions, billing and resource existence are verified only by a live run.
The workflow must be merged into the default branch before dispatch is available.

## 3. First deployment

1. Merge the tested TV4 code and let the main **push CI** complete successfully.
2. Supply the resources/variables above and enable GCP operations.
3. Run **Deploy and operate GCP → Run workflow → main → bootstrap**.

Bootstrap builds Linux AMD64 app and DB-tools images before OIDC authentication,
checks those exact local images against disposable PostgreSQL 16, then pushes
unique SHA/run tags and resolves immutable digests. It first runs the
database initializer job. Only after that job succeeds does it create the first
public HTTPS Cloud Run service, with `/health`, 512 MiB RAM, 1 CPU and scale 0–2.
The first service has no previous revision to roll back to; a failed first
bootstrap is reported as failed and requires diagnosis before retry.

Bootstrap refuses an existing service. For a service provisioned elsewhere,
initialize the DB explicitly if needed, then run `deploy`. Its configured
runtime identity, secrets, networking and probes must already be correct.

This delivers a running deployment of the repository's current app. It does not
implement TV2/TV3's unfinished authentication, CRUD or upload features.

## 4. Normal releases and rollback

Successful CI **push runs on main** trigger deployment when enabled. PR CI
cannot deploy. Manual `publish`, `bootstrap` and `deploy` also require successful
push CI for the current main SHA; stale main releases are refused before auth.

Normal deploy snapshots the current revision traffic allocation, creates a
tagged revision receiving no normal traffic, verifies health, promotes it and
checks the service URL. A post-promotion failure restores the exact previous
allocation and fails the workflow. A pre-promotion failure leaves live traffic
in place. Each workflow result records the commit, image digest and revision.

Run `rollback` with an existing ready revision name to switch back manually.
It verifies the service health and restores the original traffic if that check
fails. Database migrations or password changes are not reversed by an image
rollback. Do not delete previous working images/revisions before the grading
and recovery window ends.

All operations share one non-cancelling concurrency group. Avoid concurrent
console/Terraform releases while CD is active; external traffic changes detected
before promotion stop that release. Candidate tags are removed after the attempt.

## 5. Database operations

Run the same workflow manually on main:

| Action | Behavior |
| --- | --- |
| `initialize-db` | Explicitly creates the contract's schema, missing seed rows and demo accounts. Repeated runs preserve existing data/passwords. Never runs on every normal release. |
| `backup` | Produces a PostgreSQL 16 custom archive from an exported repeatable-read snapshot. Writes a new object under `backups/` in the backup bucket, with SHA-256, MD5 and table fingerprints. The object path is recorded in the workflow summary. |
| `restore` | Requires `backup_object` and a new `restore_database` ending in `_restore_test`. Downloads a pinned object generation, verifies its checksum, refuses an existing/source DB, restores it and checks all four tables and sequence safety. |
| `publish` | Publishes the app image without deploying a revision. |

The dedicated `db-tools` image has PostgreSQL 16 clients and uses a non-root user.
The job uses one task, no automatic retries, 1 GiB RAM and a 10-minute timeout.
Increase sizing deliberately for larger archives: its temporary filesystem
consumes memory. No dump or password is printed to logs or uploaded to a public
GitHub artifact. The bucket is the backup trust boundary; restore only backups
created by this maintenance identity.

A failed restore may leave its newly created test database for investigation.
The tool never drops or overwrites databases. After recording evidence, the
owner can remove that named test DB using the Cloud SQL console. Production
recovery requires a separately reviewed procedure; this command is a restore
**test**, not a way to overwrite production.

## 6. Local checks without GCP

```bash
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s .github/workflows/scripts -p 'test_*.py' -v
docker build -t coursehub-cloud:ci .
docker build --target db-tools -t coursehub-db-ops:ci .
bash .github/workflows/scripts/verify-db-operations.sh coursehub-db-ops:ci
bash .github/workflows/scripts/verify-stack.sh coursehub-cloud:ci
bash .github/workflows/scripts/verify-compose.sh
```

Python tests simulate Cloud Run responses to verify rollout ordering, failure
handling and traffic restoration; they do not prove GCP IAM/connectivity. Docker
tests use real PostgreSQL 16 and real `pg_dump`/`pg_restore`, with an in-memory
storage adapter instead of GCS. A storage transport test checks multipart upload
and runtime-token handling, refuses a bucket without explicit public access
prevention/uniform access, and pins downloads to one object generation. Live
GCS/OIDC/Cloud Run verification remains necessary.

For final acceptance, save: successful bootstrap/deploy run links, HTTPS health
result, a deliberate failed-release/rollback test, backup and isolated restore
success, and end-to-end application/upload evidence once the app features exist.
