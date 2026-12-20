# ==============================================================================
# CourseHub Cloud — Terraform Outputs (Owned by TV1)
# ==============================================================================

output "target_region" {
  description = "Configured GCP deployment region"
  value       = var.region
}

output "service_url" {
  description = "Public HTTPS URL of the deployed Cloud Run service"
  value       = google_cloud_run_v2_service.app.uri
}

output "health_check_url" {
  description = "Public /health endpoint URL for Test T5 and Uptime Check"
  value       = "${google_cloud_run_v2_service.app.uri}/health"
}

output "artifact_registry_url" {
  description = "Docker repository base URL in Artifact Registry"
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.docker.repository_id}"
}

output "submissions_bucket" {
  description = "Private GCS bucket name for student submissions (STORAGE_BUCKET)"
  value       = google_storage_bucket.submissions.name
}

output "backups_bucket" {
  description = "Separate private GCS bucket name for database backup/restore verification"
  value       = google_storage_bucket.backups.name
}

output "cloud_sql_instance_name" {
  description = "Cloud SQL PostgreSQL 16 instance name"
  value       = google_sql_database_instance.postgres.name
}

output "cloud_sql_connection_name" {
  description = "Cloud SQL connection name for Auth Proxy / Cloud Run"
  value       = google_sql_database_instance.postgres.connection_name
}

output "runtime_service_account_email" {
  description = "Least-privilege Cloud Run runtime service account email"
  value       = google_service_account.runtime.email
}

output "deployer_service_account_email" {
  description = "CI/CD deployer service account email (for TV4 GitHub Actions)"
  value       = google_service_account.deployer.email
}

output "db_ops_service_account_email" {
  description = "Isolated DB operations service account email (for TV4 init/backup/restore jobs)"
  value       = google_service_account.db_ops.email
}

output "monitoring_dashboard_id" {
  description = "Cloud Monitoring Dashboard resource ID"
  value       = google_monitoring_dashboard.coursehub.id
}

output "uptime_check_id" {
  description = "Cloud Monitoring /health Uptime Check ID"
  value       = google_monitoring_uptime_check_config.health.uptime_check_id
}
