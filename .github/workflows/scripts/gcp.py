"""TV4 release/DB operations. Uses gcloud; credentials are never passed as arguments."""

import argparse
import datetime
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid


ACTIONS = ("publish", "bootstrap", "deploy", "initialize-db", "backup", "restore", "rollback")


class ReleaseError(Exception):
  pass


def setting(name, pattern, default=None):
  value = os.environ.get(name, default)
  if not value or not re.fullmatch(pattern, value):
    raise ReleaseError(f"Missing or invalid {name}")
  return value


class Config:
  def __init__(self, action):
    if action not in ACTIONS:
      raise ReleaseError("Unknown action")
    if os.environ.get("GCP_DEPLOY_ENABLED") != "true":
      raise ReleaseError("Configure GCP and set GCP_DEPLOY_ENABLED=true before Cloud operations")
    self.action = action
    self.project = setting("GCP_PROJECT_ID", r"[a-z][a-z0-9-]{4,28}[a-z0-9]")
    self.region = setting("GCP_REGION", r"[a-z]+-[a-z]+[0-9]", "asia-southeast1")
    self.repository = setting("GCP_ARTIFACT_REPOSITORY", r"[a-z][a-z0-9_-]{0,62}", "coursehub")
    self.service = setting("GCP_CLOUD_RUN_SERVICE", r"[a-z][a-z0-9-]{0,39}", "coursehub-cloud")
    self.base = f"{self.region}-docker.pkg.dev/{self.project}/{self.repository}"
    self.sha = setting("RELEASE_SHA", r"[a-f0-9]{40}")
    self.job = f"{self.service}-tv4-db-ops"
    self.runtime = self.db_identity = self.connection = self.db_secret = None
    self.jwt_secret = self.seed_secret = self.storage_bucket = self.backup_bucket = None
    if action in ("bootstrap", "initialize-db", "backup", "restore"):
      self.db_identity = self.identity("GCP_DB_OPERATIONS_SERVICE_ACCOUNT")
      self.connection = setting("GCP_CLOUD_SQL_CONNECTION_NAME", re.escape(self.project) + r":[a-z0-9-]+:[a-z][a-z0-9-]+")
      self.db_secret = setting("GCP_DB_OPERATIONS_URL_SECRET", r"[A-Za-z0-9_-]{1,255}")
    if action in ("bootstrap", "initialize-db"):
      self.seed_secret = setting("GCP_SEED_PASSWORD_SECRET", r"[A-Za-z0-9_-]{1,255}")
      self.app_db_user = setting("GCP_APP_DB_USER", r"[a-z_][a-z0-9_]{0,62}", "coursehub")
    if action == "bootstrap":
      self.runtime = self.identity("GCP_RUNTIME_SERVICE_ACCOUNT")
      self.app_db_secret = setting("GCP_DATABASE_URL_SECRET", r"[A-Za-z0-9_-]{1,255}")
      self.jwt_secret = setting("GCP_JWT_SECRET", r"[A-Za-z0-9_-]{1,255}")
      self.storage_bucket = setting("GCP_STORAGE_BUCKET", r"[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]")
    if action in ("backup", "restore"):
      self.backup_bucket = setting("GCP_BACKUP_BUCKET", r"[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]")
      self.storage_bucket = setting("GCP_STORAGE_BUCKET", r"[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]")
      if self.backup_bucket == self.storage_bucket:
        raise ReleaseError("Use a separate private backup bucket, not the submissions bucket")

  def identity(self, key):
    return setting(key, r"[a-z][a-z0-9-]{4,28}[a-z0-9]@" + re.escape(self.project) + r"\.iam\.gserviceaccount\.com")

  def tag(self, tools=False):
    suffix = "-db-ops" if tools else ""
    run = setting("RELEASE_RUN", r"[a-z0-9-]{1,40}", "local")
    return f"{self.base}/{self.service}{suffix}:{self.sha}-{run}"

  def digest(self, value, tools=False):
    suffix = "-db-ops" if tools else ""
    if not re.fullmatch(re.escape(f"{self.base}/{self.service}{suffix}@sha256:") + r"[a-f0-9]{64}", value or ""):
      raise ReleaseError("Expected an immutable image digest from the configured repository")
    return value


class Runner:
  def __init__(self, config):
    self.config = config

  def gcloud(self, *args, json_output=False):
    command = ["gcloud", *args, f"--project={self.config.project}", "--quiet"]
    if json_output:
      command.append("--format=json")
    result = subprocess.run(command, capture_output=True, text=True, timeout=1200, check=False)
    if result.returncode:
      # gcloud errors may include environment values. Keep them out of CI logs.
      raise ReleaseError(f"gcloud {' '.join(args[:3])} failed; check Cloud permissions and configuration")
    if json_output:
      try:
        return json.loads(result.stdout)
      except json.JSONDecodeError as error:
        raise ReleaseError("Invalid JSON from gcloud") from error
    return result.stdout.strip()

  def service(self):
    output = self.gcloud(
      "run", "services", "describe", self.config.service, f"--region={self.config.region}",
      "--format=json(metadata.name,status.traffic,status.url,status.latestCreatedRevisionName)",
    )
    return json.loads(output)

  def health(self, url):
    if not re.fullmatch(r"https://[a-z0-9-]+\.([a-z0-9-]+\.)?run\.app", url or ""):
      raise ReleaseError("Expected a Cloud Run HTTPS URL")
    for _ in range(12):
      try:
        with urllib.request.urlopen(url + "/health", timeout=10) as response:
          data = json.load(response)
          if response.status == 200 and data.get("status") == "ok" and data.get("database") == "connected":
            return
      except (OSError, ValueError, urllib.error.URLError):
        pass
      time.sleep(5)
    raise ReleaseError("Cloud Run health check did not confirm application and database readiness")


def traffic_snapshot(service):
  result = {}
  for item in service.get("status", {}).get("traffic", []):
    percent = item.get("percent", 0)
    if not isinstance(percent, int) or not 0 <= percent <= 100:
      raise ReleaseError("Invalid traffic percentage")
    if percent:
      revision = item.get("revisionName")
      if not revision or not re.fullmatch(r"[a-z][a-z0-9-]{0,62}", revision):
        raise ReleaseError("Cannot safely snapshot the current revision traffic")
      result[revision] = result.get(revision, 0) + percent
  if sum(result.values()) != 100:
    raise ReleaseError("Existing service must have a complete traffic allocation")
  return result


def set_traffic(runner, allocation):
  runner.gcloud("run", "services", "update-traffic", runner.config.service,
    f"--region={runner.config.region}",
    "--to-revisions=" + ",".join(f"{key}={value}" for key, value in sorted(allocation.items())))


def deploy(runner, image):
  config = runner.config
  config.digest(image)
  before = runner.service()
  previous = traffic_snapshot(before)
  tag = "tv4-" + uuid.uuid4().hex[:16]
  promoted = False
  try:
    runner.gcloud("run", "deploy", config.service, f"--region={config.region}",
      f"--image={image}", "--no-traffic", f"--tag={tag}")
    candidate = runner.service()
    revision = candidate["status"]["latestCreatedRevisionName"]
    tagged = [item for item in candidate["status"]["traffic"] if item.get("tag") == tag and item.get("revisionName") == revision]
    if len(tagged) != 1:
      raise ReleaseError("Candidate revision URL is unavailable")
    runner.health(tagged[0]["url"])
    # Confirm that another operator has not changed live traffic during validation.
    if traffic_snapshot(runner.service()) != previous:
      raise ReleaseError("Live traffic changed during release; retry after coordination")
    promoted = True
    set_traffic(runner, {revision: 100})
    runner.health(before["status"]["url"])
    return {"revision": revision, "url": before["status"]["url"], "image": image}
  except Exception as error:
    if promoted:
      try:
        set_traffic(runner, previous)
      except ReleaseError as rollback_error:
        raise ReleaseError("Deployment and automatic traffic rollback failed; manual recovery is required") from rollback_error
      raise ReleaseError("Deployment verification failed; previous traffic was restored") from error
    raise
  finally:
    try:
      runner.gcloud("run", "services", "update-traffic", config.service,
        f"--region={config.region}", f"--remove-tags={tag}")
    except ReleaseError:
      # A tag cleanup issue must not hide the result of a deployment/rollback.
      print("::warning::Remove the temporary TV4 candidate tag from Cloud Run", file=sys.stderr)


def rollback(runner, revision):
  config = runner.config
  if not re.fullmatch(re.escape(config.service) + r"-[a-z0-9-]+", revision or ""):
    raise ReleaseError("Specify a revision of the configured service")
  revisions = runner.gcloud("run", "revisions", "list", f"--service={config.service}",
    f"--region={config.region}", "--format=json(metadata.name,status.conditions)")
  ready = [item for item in json.loads(revisions) if item["metadata"]["name"] == revision
    and any(condition.get("type") == "Ready" and condition.get("status") == "True"
      for condition in item.get("status", {}).get("conditions", []))]
  if len(ready) != 1:
    raise ReleaseError("Requested revision is missing or not ready")
  service = runner.service()
  previous = traffic_snapshot(service)
  try:
    set_traffic(runner, {revision: 100})
    runner.health(service["status"]["url"])
  except Exception:
    set_traffic(runner, previous)
    raise ReleaseError("Rollback health check failed; original traffic was restored")
  return {"revision": revision, "url": service["status"]["url"]}


def database_operation(runner, image, action, backup_object="", target=""):
  config = runner.config
  config.digest(image, tools=True)
  operation = "initialize" if action in ("bootstrap", "initialize-db") else action
  values = [f"DB_OPERATION={operation}"]
  secrets = [f"DATABASE_URL={config.db_secret}:latest"]
  if operation == "initialize":
    secrets.append(f"SEED_DEMO_PASSWORD={config.seed_secret}:latest")
    values.append(f"DB_APP_USER={config.app_db_user}")
  else:
    if not backup_object and operation == "backup":
      stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
      backup_object = f"backups/{stamp}-{uuid.uuid4().hex}.dump"
    if not re.fullmatch(r"backups/[a-zA-Z0-9/_\-.]+\.dump", backup_object) or ".." in backup_object:
      raise ReleaseError("Specify a backup object under backups/ ending in .dump")
    values.extend([f"DB_BACKUP_BUCKET={config.backup_bucket}", f"DB_BACKUP_OBJECT={backup_object}"])
    if operation == "restore":
      if not re.fullmatch(r"[a-z][a-z0-9_]{0,44}_restore_test", target):
        raise ReleaseError("Restore target must end in _restore_test")
      values.append(f"DB_RESTORE_DATABASE={target}")
  runner.gcloud("run", "jobs", "deploy", config.job, f"--region={config.region}",
    f"--image={image}", f"--service-account={config.db_identity}",
    f"--set-cloudsql-instances={config.connection}", "--set-secrets=" + ",".join(secrets),
    "--set-env-vars=" + ",".join(values), "--cpu=1", "--memory=1Gi",
    "--tasks=1", "--parallelism=1", "--max-retries=0", "--task-timeout=600s",
    "--labels=app=coursehub,managed-by=tv4")
  execution = json.loads(runner.gcloud("run", "jobs", "execute", config.job,
    f"--region={config.region}", "--wait", "--format=json(metadata.name,status.conditions,status.failedCount)"))
  status = execution.get("status") or {}
  conditions = status.get("conditions") or []
  if not any(item.get("type") == "Completed" and str(item.get("status")).lower() == "true" for item in conditions) \
      or int(status.get("failedCount") or 0):
    raise ReleaseError("Database job did not complete successfully")
  return {"job": config.job, "execution": execution["metadata"]["name"],
    "operation": operation, "backup_object": backup_object, "restore_database": target}


def bootstrap(runner, image, db_image):
  config = runner.config
  config.digest(image)
  # List only service names; never assume a permission error means 'not found'.
  existing = runner.gcloud("run", "services", "list", f"--region={config.region}",
    f"--filter=metadata.name={config.service}", "--format=json(metadata.name)")
  if json.loads(existing):
    raise ReleaseError("Service already exists; use deploy to preserve its configuration")
  database_operation(runner, db_image, "bootstrap")
  runner.gcloud("run", "deploy", config.service, f"--region={config.region}", f"--image={image}",
    f"--service-account={config.runtime}", f"--set-cloudsql-instances={config.connection}",
    f"--set-secrets=DATABASE_URL={config.app_db_secret}:latest,JWT_SECRET={config.jwt_secret}:latest",
    f"--set-env-vars=NODE_ENV=production,STORAGE_BUCKET={config.storage_bucket},MAX_UPLOAD_MB=10",
    "--port=8080", "--cpu=1", "--memory=512Mi", "--min-instances=0", "--max-instances=2",
    "--startup-probe=httpGet.path=/health,httpGet.port=8080,periodSeconds=10,timeoutSeconds=3,failureThreshold=12",
    "--allow-unauthenticated", "--labels=app=coursehub,managed-by=tv4")
  service = runner.service()
  runner.health(service["status"]["url"])
  return {"image": image, "url": service["status"]["url"]}


def publish(runner, tools=False):
  config = runner.config
  tag = config.tag(tools)
  # Docker obtains credentials through the short-lived gcloud credential helper.
  runner.gcloud("auth", "configure-docker", f"{config.region}-docker.pkg.dev")
  result = subprocess.run(["docker", "push", tag], capture_output=True, text=True, check=False, timeout=1200)
  if result.returncode:
    raise ReleaseError("Docker push failed; check registry permissions")
  result = runner.gcloud("artifacts", "docker", "images", "describe", tag, json_output=True)
  summary = result.get("image_summary", result.get("imageSummary", {}))
  digest = summary.get("digest", "")
  return config.digest(tag.split(":")[0] + "@" + digest, tools)


def main():
  parser = argparse.ArgumentParser(description=__doc__)
  parser.add_argument("command", choices=("check", "tag", "publish", "run"))
  parser.add_argument("--action", choices=ACTIONS, default="deploy")
  parser.add_argument("--tools", action="store_true")
  args = parser.parse_args()
  config = Config(args.action)
  if args.command == "check":
    config.identity("GCP_DEPLOY_SERVICE_ACCOUNT")
    setting("GCP_WORKLOAD_IDENTITY_PROVIDER", r"projects/\d+/locations/global/workloadIdentityPools/[a-z0-9-]+/providers/[a-z0-9-]+")
    if args.action == "restore":
      setting("RESTORE_DATABASE", r"[a-z][a-z0-9_]{0,44}_restore_test")
      setting("BACKUP_OBJECT", r"backups/[a-zA-Z0-9/_\-.]+\.dump")
    if args.action == "backup" and os.environ.get("BACKUP_OBJECT"):
      setting("BACKUP_OBJECT", r"backups/[a-zA-Z0-9/_\-.]+\.dump")
    if args.action in ("backup", "restore") and ".." in os.environ.get("BACKUP_OBJECT", ""):
      raise ReleaseError("Backup object may not contain '..'")
    if args.action == "rollback":
      setting("ROLLBACK_REVISION", re.escape(config.service) + r"-[a-z0-9-]+")
    print("GCP configuration validated; no Cloud resource was changed.")
    return
  if args.command == "tag":
    print(config.tag(args.tools))
    return
  runner = Runner(config)
  if args.command == "publish":
    print(publish(runner, args.tools))
    return
  image = os.environ.get("GCP_IMAGE_DIGEST", "")
  db_image = os.environ.get("GCP_DB_IMAGE_DIGEST", "")
  if args.action == "deploy":
    result = deploy(runner, image)
  elif args.action == "bootstrap":
    result = bootstrap(runner, image, db_image)
  elif args.action in ("initialize-db", "backup", "restore"):
    result = database_operation(runner, db_image, args.action,
      os.environ.get("BACKUP_OBJECT", ""), os.environ.get("RESTORE_DATABASE", ""))
  elif args.action == "rollback":
    result = rollback(runner, os.environ.get("ROLLBACK_REVISION", ""))
  else:
    result = {"image": image, "db_image": db_image}
  print(json.dumps({"status": "complete", **result}))


if __name__ == "__main__":
  try:
    main()
  except (ReleaseError, OSError, ValueError, KeyError, subprocess.SubprocessError) as error:
    # Only our own controlled messages are safe to display.
    message = str(error) if isinstance(error, ReleaseError) else "GCP operation failed; inspect configuration and Cloud status"
    print(f"ERROR: {message}", file=sys.stderr)
    sys.exit(1)
