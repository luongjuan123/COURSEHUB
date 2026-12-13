# ==============================================================================
# CourseHub Cloud — Terraform Main Skeleton (Owned by TV1)
# ==============================================================================
# Tuần 1: Nhóm chốt 1 nền tảng (Phương án A: GCP khuyến nghị hoặc B: AWS).
# Tuần 7: TV1 mở comment và hoàn thiện các resource cho nền tảng đã chọn:
#   1. Compute (Cloud Run / ECS Fargate) — chỉ mở cổng 80/443
#   2. Managed PostgreSQL 16 (Cloud SQL / RDS) — KHÔNG mở public 0.0.0.0/0:5432
#   3. Private Object Storage Bucket (GCS / S3) cho file bài nộp
#   4. Secret Manager + Least Privilege IAM Service Account/Role
#   5. Budget Alert (50%, 80%, 100%)
# ==============================================================================

terraform {
  required_version = ">= 1.6.0"
}

# --- PHƯƠNG ÁN A (Khuyến nghị): Google Cloud Platform (asia-southeast1) ---
# provider "google" {
#   project = var.project_id
#   region  = var.region
# }

# --- PHƯƠNG ÁN B: Amazon Web Services (ap-southeast-1) ---
# provider "aws" {
#   region = var.region
# }
