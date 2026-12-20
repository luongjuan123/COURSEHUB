# ==============================================================================
# CourseHub Cloud — Compute (Cloud Run v2) & HTTPS Domain Mapping (Owned by TV1)
# ==============================================================================
# Tuân thủ Chương 3 & Chương 4 Đặc tả CourseHub Cloud:
#   - Region Singapore (asia-southeast1), tự co giãn về 0 (min_instance_count = 0)
#   - Chỉ mở truy cập HTTP/HTTPS (cổng 80/443 qua Google Front End, app lắng nghe 8080)
#   - Gắn Cloud SQL Auth Proxy socket (/cloudsql) & tiêm Secret Manager env vars
#   - Startup/Liveness Probe kiểm tra GET /health
# ==============================================================================

resource "google_cloud_run_v2_service" "app" {
  name     = var.service_name
  location = var.region
  project  = var.project_id
  ingress  = "INGRESS_TRAFFIC_ALL"

  template {
    service_account = google_service_account.runtime.email

    scaling {
      min_instance_count = 0
      max_instance_count = var.max_instances
    }

    volumes {
      name = "cloudsql"
      cloud_sql_instance {
        instances = [google_sql_database_instance.postgres.connection_name]
      }
    }

    containers {
      image = var.container_image

      ports {
        container_port = 8080
      }

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
        cpu_idle          = true
        startup_cpu_boost = true
      }

      volume_mounts {
        name       = "cloudsql"
        mount_path = "/cloudsql"
      }

      env {
        name  = "NODE_ENV"
        value = "production"
      }

      env {
        name  = "STORAGE_BUCKET"
        value = google_storage_bucket.submissions.name
      }

      env {
        name  = "MAX_UPLOAD_MB"
        value = tostring(var.max_upload_mb)
      }

      env {
        name  = "CORS_ORIGIN"
        value = var.cors_origin
      }

      env {
        name = "DATABASE_URL"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.database_url.secret_id
            version = "latest"
          }
        }
      }

      env {
        name = "JWT_SECRET"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.jwt_secret.secret_id
            version = "latest"
          }
        }
      }

      startup_probe {
        initial_delay_seconds = 5
        timeout_seconds       = 5
        period_seconds        = 10
        failure_threshold     = 12

        http_get {
          path = "/health"
          port = 8080
        }
      }

      liveness_probe {
        initial_delay_seconds = 15
        timeout_seconds       = 3
        period_seconds        = 30
        failure_threshold     = 3

        http_get {
          path = "/health"
          port = 8080
        }
      }
    }

    labels = {
      app         = var.service_name
      environment = var.environment
      managed_by  = "terraform"
    }
  }

  depends_on = [
    google_project_service.enabled["run.googleapis.com"],
    google_secret_manager_secret_version.database_url,
    google_secret_manager_secret_version.jwt_secret,
    google_secret_manager_secret_iam_member.runtime_database_url,
    google_secret_manager_secret_iam_member.runtime_jwt_secret,
    google_project_iam_member.runtime_cloudsql_client,
    google_storage_bucket_iam_member.runtime_submissions,
  ]

  lifecycle {
    ignore_changes = [
      template[0].containers[0].image,
    ]
  }
}

resource "google_cloud_run_v2_service_iam_member" "public_invoker" {
  count = var.enable_cloud_run_public ? 1 : 0

  project  = var.project_id
  location = google_cloud_run_v2_service.app.location
  name     = google_cloud_run_v2_service.app.name
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# Optional Custom Domain + Managed SSL Certificate (+0,25đ bonus item)
resource "google_cloud_run_domain_mapping" "custom" {
  count = var.custom_domain != "" ? 1 : 0

  location = var.region
  name     = var.custom_domain
  project  = var.project_id

  metadata {
    namespace = var.project_id
  }

  spec {
    route_name = google_cloud_run_v2_service.app.name
  }

  depends_on = [google_cloud_run_v2_service.app]
}
