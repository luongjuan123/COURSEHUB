# TV1 populates real resource outputs after completing main.tf in Week 7

output "target_region" {
  description = "Configured deployment region"
  value       = var.region
}

output "service_url" {
  description = "Public HTTPS URL of deployed CourseHub Cloud service"
  value       = "TODO: bind to Cloud Run / ALB output"
}

output "submissions_bucket" {
  description = "Private Object Storage bucket name for student submissions"
  value       = "TODO: bind to GCS / S3 bucket output"
}
