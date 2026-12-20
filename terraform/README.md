# Terraform & Google Cloud Platform Operations — CourseHub Cloud (Owned by TV1)

> **Thành viên phụ trách:** TV1 (Nhóm trưởng & Cloud/DevOps Lead)  
> **Nền tảng Cloud đã chốt:** **Google Cloud Platform (GCP)** — Region Singapore (`asia-southeast1`)  
> **Hạng mục điểm cộng:** Infrastructure as Code bằng Terraform (**+0,5 điểm**, Mục 5.2)

---

## 1. Kiến trúc GCP được khởi tạo tự động

Toàn bộ hạ tầng 3 tầng chuẩn bảo mật trong `terraform/` bao gồm:

| File | Thành phần GCP | Vai trò & Thiết lập bảo mật |
| :--- | :--- | :--- |
| [versions.tf](versions.tf) | Terraform `>= 1.6.0`, Provider `hashicorp/google ~> 5.40` | Khóa phiên bản provider và đọc metadata Project |
| [apis.tf](apis.tf) | `google_project_service` (11 APIs) | Bật Cloud Run, Artifact Registry, Cloud SQL, GCS, Secret Manager, Logging, Monitoring, IAM, IAM Credentials, STS, Billing Budgets |
| [iam.tf](iam.tf) | `coursehub-runtime` & `coursehub-deployer` SA | Least Privilege: tách biệt SA chạy app và SA deploy CI/CD cho TV4 |
| [artifact_registry.tf](artifact_registry.tf) | `google_artifact_registry_repository` | Kho chứa Docker image tại `asia-southeast1` + giữ 5 version gần nhất |
| [storage.tf](storage.tf) | `google_storage_bucket` (2 Private Buckets) | Bucket bài nộp & bucket backup DB riêng biệt; `public_access_prevention = "enforced"`, Uniform Access, versioning + lifecycle 30 ngày |
| [database.tf](database.tf) | `google_sql_database_instance` (PostgreSQL 16) | `db-f1-micro`, 10 GB SSD, **không mở cổng 5432 công khai**, Automated Backup 7 bản |
| [secrets.tf](secrets.tf) | Secret Manager (`DATABASE_URL`, `JWT_SECRET`, DB pass) | Sinh mật khẩu ngẫu nhiên qua `random_password`, chỉ cấp `secretAccessor` cho `coursehub-runtime` |
| [main.tf](main.tf) | Cloud Run v2 + Custom Domain Mapping | Scale `0 → 5`, 1 vCPU / 512 MiB, gắn `/cloudsql` Unix socket, Probe `GET /health` |
| [observability.tf](observability.tf) | Dashboard, Uptime Check, Alert Policy, Budget Alert | 5 biểu đồ giám sát + Uptime Check `/health` + cảnh báo 5xx + Budget 50%/80%/100% |
| [outputs.tf](outputs.tf) | Terraform Outputs | Xuất URL công khai, `/health`, Bucket name, Cloud SQL connection name, SA emails |

---

## 2. Checklist Tuần 1 (Thiết lập Tài khoản & An toàn GitHub)

1. Tạo một **GCP Project riêng** cho môn học (không dùng chung với project cá nhân khác).
2. Bật **MFA (2-Step Verification)** cho tài khoản Google Owner ngay từ Tuần 1; hạn chế đăng nhập Root/Owner hằng ngày.
3. Gắn Billing Account và giữ nguyên mức cảnh báo ngân sách (`monthly_budget_usd = 10` USD, ngưỡng `50% / 80% / 100%`).
4. Trên GitHub Repo → **Settings → Branches**, bật **Branch Protection** cho `main` (Require PR + 1 approval, chặn force-push).

---

## 3. Quy trình triển khai với Terraform

```bash
cd terraform

# 1. Tạo file biến cục bộ (TUYỆT ĐỐI KHÔNG commit terraform.tfvars)
cp terraform.tfvars.example terraform.tfvars
# Mở terraform.tfvars điền project_id thật, alert_email, và billing_account_id (nếu bật budget)

# 2. Khởi tạo provider & kiểm tra kế hoạch triển khai
terraform init
terraform plan

# 3. Dựng toàn bộ hạ tầng GCP
terraform apply
```

### Kết nối Docker image của TV4 sau khi build xong
1. Lấy URI kho chứa từ output:
   ```bash
   terraform output -raw artifact_registry_url
   ```
2. Push image `v1.0` lên Artifact Registry:
   ```bash
   gcloud auth configure-docker asia-southeast1-docker.pkg.dev
   docker build -t asia-southeast1-docker.pkg.dev/<PROJECT_ID>/coursehub/coursehub-cloud:v1.0 ..
   docker push asia-southeast1-docker.pkg.dev/<PROJECT_ID>/coursehub/coursehub-cloud:v1.0
   ```
3. Cập nhật `container_image` trong `terraform.tfvars` rồi chạy `terraform apply` (hoặc để pipeline CI/CD của TV4 dùng `coursehub-deployer` SA tự deploy).

---

## 4. Truy vấn Cloud Logging & Monitoring (Phục vụ Test T7 & Báo cáo)

- **Lọc log request `/health` (Test T5/T7) trên Cloud Logging:**
  ```text
  resource.type="cloud_run_revision"
  resource.labels.service_name="coursehub-cloud"
  jsonPayload.path="/health"
  ```
- **Lọc log lỗi HTTP 4xx/5xx (Test T6/T7) trên Cloud Logging:**
  ```text
  resource.type="cloud_run_revision"
  resource.labels.service_name="coursehub-cloud"
  jsonPayload.status>=400
  ```
- **Dashboard Giám sát (Cloud Monitoring → Dashboards):** Mở `CourseHub Cloud — Observability Dashboard (prod)` để xem đồng thời 5 biểu đồ: CPU (%), Memory (%), HTTP Requests/phút, Lỗi 4xx/5xx và Độ trễ P95.

---

## 5. Quản lý chi phí & Dọn sạch tài nguyên sau khi chấm

Sử dụng script [scripts/cost-control.sh](scripts/cost-control.sh):

```bash
chmod +x terraform/scripts/cost-control.sh

# Kiểm tra toàn bộ tài nguyên đang bật
./terraform/scripts/cost-control.sh status <PROJECT_ID>

# Tạm tắt Cloud SQL ngoài giờ chấm bài (tiết kiệm ~$9.5–14/tháng)
./terraform/scripts/cost-control.sh pause-db <PROJECT_ID>

# Bật lại Cloud SQL trước khi giảng viên kiểm thử và kiểm tra /health
./terraform/scripts/cost-control.sh resume-db <PROJECT_ID> coursehub-cloud-pg16 <SERVICE_URL>

# TUẦN 10 (Sau khi chấm xong): Xóa sạch toàn bộ tài nguyên tính phí và kiểm chứng
./terraform/scripts/cost-control.sh destroy-all <PROJECT_ID>
```
