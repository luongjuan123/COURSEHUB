# ==============================================================================
# CourseHub Cloud — Terraform Input Variables (Owned by TV1)
# ==============================================================================

variable "project_id" {
  description = "Dedicated Google Cloud Project ID for CourseHub Cloud"
  type        = string

  validation {
    condition     = length(trimspace(var.project_id)) > 0 && var.project_id != "replace-with-your-gcp-project-id"
    error_message = "Set a valid GCP project_id in terraform.tfvars (do not leave the placeholder)."
  }
}

variable "region" {
  description = "Target GCP region (default Singapore: asia-southeast1 per Section 4.1)"
  type        = string
  default     = "asia-southeast1"

  validation {
    condition     = can(regex("^[a-z]+-[a-z]+[0-9]+$", var.region))
    error_message = "Region must be a valid GCP region identifier such as asia-southeast1."
  }
}

variable "environment" {
  description = "Deployment environment label (e.g., prod, staging)"
  type        = string
  default     = "prod"
}

variable "service_name" {
  description = "Base name for Cloud Run service and related GCP resources"
  type        = string
  default     = "coursehub-cloud"
}

variable "artifact_repo_id" {
  description = "Artifact Registry Docker repository ID"
  type        = string
  default     = "coursehub"
}

variable "container_image" {
  description = "Container image URI with immutable tag. Replace default hello image with asia-southeast1-docker.pkg.dev/<project_id>/coursehub/coursehub-cloud:v1.0 after first push."
  type        = string
  default     = "us-docker.pkg.dev/cloudrun/container/hello"
}

variable "db_tier" {
  description = "Cloud SQL PostgreSQL 16 machine tier (db-f1-micro minimizes monthly cost)"
  type        = string
  default     = "db-f1-micro"
}

variable "db_name" {
  description = "Application PostgreSQL database name"
  type        = string
  default     = "coursehub"
}

variable "db_user" {
  description = "Application PostgreSQL user name"
  type        = string
  default     = "coursehub"
}

variable "db_disk_size_gb" {
  description = "Cloud SQL SSD disk size in GB"
  type        = number
  default     = 10
}

variable "db_deletion_protection" {
  description = "Prevent accidental Cloud SQL deletion (keep false for clean terraform destroy after grading)"
  type        = bool
  default     = false
}

variable "allow_bucket_force_destroy" {
  description = "Allow terraform destroy to delete non-empty submissions bucket after grading"
  type        = bool
  default     = true
}

variable "max_upload_mb" {
  description = "Maximum student submission upload size in MB (per api-contract.md)"
  type        = number
  default     = 10
}

variable "max_instances" {
  description = "Maximum Cloud Run autoscaling instances (min_instance_count is 0 for free tier)"
  type        = number
  default     = 5
}

variable "cors_origin" {
  description = "Allowed CORS origin for Express backend (empty uses same-origin or dynamic origin)"
  type        = string
  default     = ""
}

variable "custom_domain" {
  description = "Optional verified custom domain mapped to Cloud Run (e.g., coursehub.yourdomain.me)"
  type        = string
  default     = ""
}

variable "enable_cloud_run_public" {
  description = "Grant roles/run.invoker to allUsers so the web app is publicly accessible over HTTPS"
  type        = bool
  default     = true
}

variable "enable_billing_budget" {
  description = "Enable GCP Billing Budget Alert (50%, 80%, 100%). Requires billing_account_id."
  type        = bool
  default     = false
}

variable "billing_account_id" {
  description = "GCP Billing Account ID (format XXXXXX-XXXXXX-XXXXXX) when enable_billing_budget = true"
  type        = string
  default     = ""
}

variable "budget_currency" {
  description = "ISO 4217 currency code matching the GCP billing account (e.g., USD or VND)"
  type        = string
  default     = "USD"
}

variable "monthly_budget_usd" {
  description = "Monthly budget alert threshold amount (in budget_currency units)"
  type        = number
  default     = 10
}

variable "alert_email" {
  description = "Email address for Cloud Monitoring and Billing Budget notifications"
  type        = string
  default     = ""
}
