# ==============================================================================
# CourseHub Cloud — Private Object Storage Bucket (Owned by TV1)
# ==============================================================================
# Tuân thủ Mục 3.2 & 4.2:
#   - Chặn hoàn toàn truy cập công khai (public_access_prevention = "enforced")
#   - Uniform bucket-level access
#   - Chỉ cấp quyền storage.objectAdmin cho duy nhất coursehub-runtime SA
# ==============================================================================

resource "google_storage_bucket" "submissions" {
  name                        = "${var.project_id}-${var.service_name}-submissions"
  location                    = var.region
  project                     = var.project_id
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = var.allow_bucket_force_destroy

  versioning {
    enabled = true
  }

  lifecycle_rule {
    condition {
      days_since_noncurrent_time = 30
      num_newer_versions         = 3
    }
    action {
      type = "Delete"
    }
  }

  depends_on = [google_project_service.enabled["storage.googleapis.com"]]
}

resource "google_storage_bucket_iam_member" "runtime_submissions" {
  bucket = google_storage_bucket.submissions.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.runtime.email}"
}

# Separate private bucket for pg_dump / pg_restore verification backups (TV4 ops)
resource "google_storage_bucket" "backups" {
  name                        = "${var.project_id}-${var.service_name}-backups"
  location                    = var.region
  project                     = var.project_id
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = var.allow_bucket_force_destroy

  versioning {
    enabled = true
  }

  lifecycle_rule {
    condition {
      age = 30
    }
    action {
      type = "Delete"
    }
  }

  depends_on = [google_project_service.enabled["storage.googleapis.com"]]
}

resource "google_storage_bucket_iam_member" "db_ops_backups" {
  bucket = google_storage_bucket.backups.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.db_ops.email}"
}

# Required by TV4 operations.cjs privateHeaders() to verify bucket privacy policy
resource "google_storage_bucket_iam_member" "db_ops_backups_reader" {
  bucket = google_storage_bucket.backups.name
  role   = "roles/storage.legacyBucketReader"
  member = "serviceAccount:${google_service_account.db_ops.email}"
}
