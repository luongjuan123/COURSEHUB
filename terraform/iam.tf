# ==============================================================================
# CourseHub Cloud — IAM Least Privilege Service Accounts (Owned by TV1)
# ==============================================================================
# Tuân thủ Mục 4.2: Không dùng tài khoản quản trị cao nhất cho hoạt động hằng ngày.
#   1. coursehub-runtime : Gắn cho Cloud Run container (chỉ có quyền DB client,
#      ghi Log/Metric, đọc/ghi đúng 1 Bucket bài nộp, đọc đúng 2 Secret cần thiết).
#   2. coursehub-deployer: Dành cho CI/CD GitHub Actions (TV4) push image & deploy.
# ==============================================================================

resource "google_service_account" "runtime" {
  account_id   = "coursehub-runtime"
  display_name = "CourseHub Cloud Run Runtime SA"
  description  = "Least-privilege runtime identity for CourseHub Cloud Run service"
  project      = var.project_id

  depends_on = [google_project_service.enabled["iam.googleapis.com"]]
}

resource "google_project_iam_member" "runtime_cloudsql_client" {
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = "serviceAccount:${google_service_account.runtime.email}"
}

resource "google_project_iam_member" "runtime_log_writer" {
  project = var.project_id
  role    = "roles/logging.logWriter"
  member  = "serviceAccount:${google_service_account.runtime.email}"
}

resource "google_project_iam_member" "runtime_metric_writer" {
  project = var.project_id
  role    = "roles/monitoring.metricWriter"
  member  = "serviceAccount:${google_service_account.runtime.email}"
}

# --- CI/CD Deployer Service Account (for TV4 GitHub Actions pipeline) ---

resource "google_service_account" "deployer" {
  account_id   = "coursehub-deployer"
  display_name = "CourseHub CI/CD Deployer SA"
  description  = "Least-privilege identity for GitHub Actions to push images and deploy Cloud Run"
  project      = var.project_id

  depends_on = [google_project_service.enabled["iam.googleapis.com"]]
}

resource "google_project_iam_member" "deployer_artifact_writer" {
  project = var.project_id
  role    = "roles/artifactregistry.writer"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

resource "google_project_iam_member" "deployer_run_developer" {
  project = var.project_id
  role    = "roles/run.developer"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

# Allow deployer SA to attach ONLY the runtime SA when updating Cloud Run revisions
resource "google_service_account_iam_member" "deployer_act_as_runtime" {
  service_account_id = google_service_account.runtime.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.deployer.email}"
}

# --- Isolated Database Operations Service Account (TV4 init / backup / restore) ---

resource "google_service_account" "db_ops" {
  account_id   = "coursehub-db-ops"
  display_name = "CourseHub Database Operations SA"
  description  = "Least-privilege identity for Cloud Run Jobs running DB init, backup, and restore"
  project      = var.project_id

  depends_on = [google_project_service.enabled["iam.googleapis.com"]]
}

resource "google_project_iam_member" "db_ops_cloudsql_client" {
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = "serviceAccount:${google_service_account.db_ops.email}"
}

resource "google_project_iam_member" "db_ops_log_writer" {
  project = var.project_id
  role    = "roles/logging.logWriter"
  member  = "serviceAccount:${google_service_account.db_ops.email}"
}

resource "google_service_account_iam_member" "deployer_act_as_db_ops" {
  service_account_id = google_service_account.db_ops.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.deployer.email}"
}
