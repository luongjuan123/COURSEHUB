# ==============================================================================
# CourseHub Cloud — Artifact Registry Docker Repository (Owned by TV1)
# ==============================================================================

resource "google_artifact_registry_repository" "docker" {
  location      = var.region
  repository_id = var.artifact_repo_id
  description   = "Docker container images for CourseHub Cloud"
  format        = "DOCKER"
  project       = var.project_id

  cleanup_policies {
    id     = "keep-recent-versions"
    action = "KEEP"
    most_recent_versions {
      keep_count = 5
    }
  }

  depends_on = [google_project_service.enabled["artifactregistry.googleapis.com"]]
}
