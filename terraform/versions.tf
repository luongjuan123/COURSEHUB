# ==============================================================================
# CourseHub Cloud — Terraform Providers & Version Constraints (Owned by TV1)
# ==============================================================================

terraform {
  required_version = ">= 1.6.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.40"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

# Used by Billing Budget Alert (project number lookup)
data "google_project" "current" {
  project_id = var.project_id
}
