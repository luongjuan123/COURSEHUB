# ==============================================================================
# CourseHub Cloud — Managed PostgreSQL 16 (Cloud SQL, Owned by TV1)
# ==============================================================================
# Tuân thủ Mục 4.2 & 4.4:
#   - KHÔNG mở cổng 5432 công khai ra Internet (không khai báo authorized_networks)
#   - Cloud Run kết nối an toàn qua Cloud SQL Auth Proxy Unix socket (/cloudsql/...)
#   - Bật Automated Daily Backup (giữ 7 bản) phục vụ hạng mục +0,25đ (Mục 5.2)
# ==============================================================================

resource "random_password" "db_password" {
  length  = 28
  special = false
}

resource "google_sql_database_instance" "postgres" {
  name                = "${var.service_name}-pg16"
  project             = var.project_id
  region              = var.region
  database_version    = "POSTGRES_16"
  deletion_protection = var.db_deletion_protection

  settings {
    tier              = var.db_tier
    availability_type = "ZONAL"
    disk_type         = "PD_SSD"
    disk_size         = var.db_disk_size_gb
    disk_autoresize   = false
    activation_policy = "ALWAYS"

    ip_configuration {
      ipv4_enabled = true
      ssl_mode     = "ENCRYPTED_ONLY"
      # Không khai báo authorized_networks => chặn hoàn toàn kết nối TCP trực tiếp từ 0.0.0.0/0:5432
    }

    backup_configuration {
      enabled                        = true
      start_time                     = "19:00" # 02:00 sáng giờ Việt Nam (UTC+7)
      point_in_time_recovery_enabled = false

      backup_retention_settings {
        retained_backups = 7
        retention_unit   = "COUNT"
      }
    }

    user_labels = {
      app         = var.service_name
      environment = var.environment
      managed_by  = "terraform"
    }
  }

  depends_on = [google_project_service.enabled["sqladmin.googleapis.com"]]
}

resource "google_sql_database" "coursehub" {
  name     = var.db_name
  project  = var.project_id
  instance = google_sql_database_instance.postgres.name
}

resource "google_sql_user" "coursehub" {
  name     = var.db_user
  project  = var.project_id
  instance = google_sql_database_instance.postgres.name
  password = random_password.db_password.result
}
