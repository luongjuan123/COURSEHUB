variable "cloud_provider" {
  description = "Chosen cloud platform: gcp or aws"
  type        = string
  default     = "gcp"
}

variable "project_id" {
  description = "GCP Project ID or AWS Account alias"
  type        = string
  default     = "coursehub-cloud-demo"
}

variable "region" {
  description = "Singapore region (asia-southeast1 for GCP, ap-southeast-1 for AWS)"
  type        = string
  default     = "asia-southeast1"
}

variable "environment" {
  description = "Deployment environment name"
  type        = string
  default     = "prod"
}

variable "container_image" {
  description = "Container image URI with immutable version tag (e.g., coursehub-cloud:v1.0)"
  type        = string
  default     = "coursehub-cloud:v1.0"
}

variable "monthly_budget_usd" {
  description = "Monthly budget alert threshold in USD"
  type        = number
  default     = 10
}
