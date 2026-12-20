# CourseHub Cloud — Hệ thống Quản lý Syllabus & Nộp Bài tập trên Cloud

Ứng dụng web quản lý học phần trên nền tảng điện toán đám mây (**Google Cloud Platform — Region `asia-southeast1` Singapore**), kết hợp:
- **Trang Syllabus 10 tuần (phong cách Stanford):** Hiển thị lịch trình học tập 10 tuần, tài liệu/slide và bài tập đính kèm (hỗ trợ cả chế độ **Demo** trực tiếp trên trình duyệt và chế độ dữ liệu thật từ PostgreSQL).
- **Không gian Bài tập & Nộp bài (phong cách Google Classroom rút gọn):** Đăng ký/đăng nhập JWT, lọc bài tập **Chưa nộp** (`?status=pending`) / **Đã nộp** (`?status=completed`), nộp bài (PDF/ZIP ≤ 10 MB lên private Google Cloud Storage hoặc URL + ghi chú), cập nhật hoặc xóa bài nộp trước hạn; Giảng viên CRUD tuần học và bài tập.

- **Public HTTPS URL (Live):** https://coursehub-cloud-gysvbddtla-as.a.run.app
- **Health Check Endpoint:** https://coursehub-cloud-gysvbddtla-as.a.run.app/health
- **GCP Project:** `coursehub-cloud-202612` (`asia-southeast1` — Singapore)
- **Tài liệu nộp cuối kỳ:** [Báo cáo PDF (19 trang)](docs/BaoCao_CourseHub_Cloud.pdf) · [Báo cáo Word (Times New Roman)](docs/BaoCao_CourseHub_Cloud.docx) · [Slide thuyết trình (14 slide PDF)](docs/Slide_CourseHub_Cloud.pdf) · [Slide tương tác HTML](docs/Slide_CourseHub_Cloud.html) · [Kịch bản Video demo (6:15)](docs/video-demo-script.md) · [Ảnh chụp live](docs/screenshots/)

---

## 1. Mô tả Project & Thành viên nhóm
Xem chi tiết ma trận RACI và bảng tỷ lệ đóng góp tại [docs/team-roles.md](docs/team-roles.md).

| Vai trò | Thành viên | Phạm vi chính |
| :--- | :--- | :--- |
| **TV1** | `[Điền tên]` | Nhóm trưởng, Cloud/DevOps, Terraform (`terraform/`), Observability, Budget Alert, `docs/architecture.png` |
| **TV2** | `[Hoàn thiện khi tích hợp]` | Backend REST API 14 endpoints (Node.js/Express), JWT, RBAC, GCS upload, unit tests (`backend/src/`, `backend/tests/`) |
| **TV3** | `[Điền tên]` | Frontend & UX responsive (React 18 + Vite 5, `frontend/`) |
| **TV4** | `[Điền tên]` | Database PostgreSQL 16, Seed idempotent, Multi-stage Docker, Backup/Restore, CI/CD (`backend/db/`, `Dockerfile`, `.github/workflows/`) |
| **TV5** | `[Điền tên]` | QA (T1–T7), E2E script (`tests/verify-e2e.mjs`), Load Test k6 (`tests/load/k6-deadline-rush.js`), Tài liệu & Báo cáo |

**Tài khoản demo (dữ liệu mẫu 10 tuần, 6 bài tập, 2 bài đã nộp / 4 chưa nộp):**
- Giảng viên: `instructor@coursehub.demo` (`INSTRUCTOR`)
- Sinh viên: `student@coursehub.demo` (`STUDENT`)
- Mật khẩu demo **không lưu trong Git** — lấy từ Secret Manager (quyền owner dự án):
  ```bash
  gcloud secrets versions access latest --secret=coursehub-cloud-seed-password --project=coursehub-cloud-202612
  ```

---

## 2. Sơ đồ kiến trúc
- File sơ đồ kiến trúc: [docs/architecture.png](docs/architecture.png).
- Mô hình 3 tầng thực tế trên GCP (`asia-southeast1`):
  - **Presentation + Application (Cloud Run v2 `coursehub-cloud`):** 1 container non-root phục vụ SPA React (`/app/public`) + REST API Express (`/api/v1/*`, `/health`), scale `0 → 5`, 1 vCPU / 512 MiB RAM, managed HTTPS.
  - **Database (Cloud SQL PostgreSQL 16 `coursehub-cloud-pg16`):** `db-f1-micro`, 10 GB PD-SSD, **không mở cổng 5432 công khai**, kết nối qua Cloud SQL Auth Proxy Unix socket (`/cloudsql/...`), automated daily backups + GCS logical backup verification.
  - **Object Storage (Google Cloud Storage):** 2 private buckets tách biệt (`uniform_bucket_level_access = true`, `public_access_prevention = "enforced"`):
    - Bài nộp: `coursehub-cloud-202612-coursehub-cloud-submissions`
    - Backup DB: `coursehub-cloud-202612-coursehub-cloud-backups`
  - **Security & Observability:** Secret Manager (`coursehub-cloud-database-url`, `coursehub-cloud-jwt-secret`, `coursehub-cloud-db-password`, `coursehub-cloud-seed-password`), 3 Least-Privilege Service Accounts (`coursehub-runtime`, `coursehub-deployer`, `coursehub-db-ops`), Cloud Logging JSON, Cloud Monitoring Dashboard (5 chỉ số), Uptime Check 60s, Alert Policy HTTP 5xx (`REDUCE_SUM`), Budget Alert (`250,000 VND/tháng` tại ngưỡng 50% / 80% / 100%).

---

## 3. Công nghệ & Dịch vụ Cloud sử dụng
- **Frontend:** React 18 + Vite 5 (Inter font đóng gói cục bộ, responsive desktop/mobile)
- **Backend:** Node.js 20/24 + Express 4 + JWT + bcryptjs + Multer + Native Fetch GCS JSON API
- **Database:** PostgreSQL 16 (Cloud SQL for PostgreSQL)
- **Object Storage:** Google Cloud Storage (Private Buckets)
- **Container & CI/CD:** Multi-stage Docker (`runtime` & `db-tools`), Docker Compose, GitHub Actions
- **IaC & Load Test:** Terraform (`>= 1.6`, provider `google ~> 5.40`), k6 (`grafana/k6`)
- **Region:** Singapore (`asia-southeast1` — RTT thấp từ Việt Nam ~35–50 ms)

---

## 4. Cách chạy trên máy cá nhân (Local)

```bash
# 1. Clone repo & cấu hình chống lệch dòng
git clone https://github.com/luongjuan123/COURSEHUB.git
cd COURSEHUB
git config core.autocrlf input
git config pull.rebase true

# 2. Tạo file biến môi trường cục bộ (KHÔNG commit .env)
cp .env.example .env

# 3. Khởi chạy toàn bộ stack (PostgreSQL 16 + Backend :8080 + Frontend :5173)
docker compose up --build

# 4. Nạp tài khoản demo (tùy chọn)
SEED_DEMO_PASSWORD='<your-8+-char-password>' docker compose --profile tools run --rm seed-demo
```

Hoặc chạy thủ công từng dịch vụ (chỉ bật PostgreSQL bằng Docker):
```bash
docker compose up db -d
cp .env.example backend/.env
cd backend && npm install --no-package-lock && npm run dev
# Terminal mới:
cd frontend && npm install --no-package-lock && npm run dev
```

---

## 5. Cách build Docker image
```bash
# Build image production multi-stage (backend + built frontend tại /app/public)
docker build -t coursehub-cloud:v1.0 .

# Build image công cụ DB tách riêng (PostgreSQL 16 init/backup/restore)
docker build --target db-tools -t coursehub-db-tools:v1.0 .

# Chạy container kiểm thử cục bộ
docker run --env-file .env -p 8080:8080 coursehub-cloud:v1.0

# Chạy bộ kiểm thử toàn stack (schema, seed, SPA, restart T4, backup/restore, /health 503)
bash .github/workflows/scripts/verify-stack.sh coursehub-cloud:v1.0
```

---

## 6. Các bước triển khai lên Google Cloud (GCP)
1. **Tạo GCP Project riêng & gắn Billing** tại `asia-southeast1` (bật MFA cho tài khoản Owner).
2. **Bật bootstrap APIs & tạo Artifact Registry qua Terraform:**
   ```bash
   gcloud services enable serviceusage.googleapis.com cloudresourcemanager.googleapis.com artifactregistry.googleapis.com --project=<PROJECT_ID>
   cd terraform && cp terraform.tfvars.example terraform.tfvars   # Điền project_id, billing_account_id, budget_currency, alert_email
   terraform init
   terraform apply -target=google_project_service.enabled -target=google_artifact_registry_repository.docker
   ```
3. **Build & push Docker images (`v1.0`):**
   ```bash
   gcloud auth configure-docker asia-southeast1-docker.pkg.dev
   docker build -t asia-southeast1-docker.pkg.dev/<PROJECT_ID>/coursehub/coursehub-cloud:v1.0 ..
   docker build --target db-tools -t asia-southeast1-docker.pkg.dev/<PROJECT_ID>/coursehub/coursehub-db-tools:v1.0 ..
   docker push asia-southeast1-docker.pkg.dev/<PROJECT_ID>/coursehub/coursehub-cloud:v1.0
   docker push asia-southeast1-docker.pkg.dev/<PROJECT_ID>/coursehub/coursehub-db-tools:v1.0
   ```
4. **Cập nhật `container_image` trong `terraform/terraform.tfvars` và chạy `terraform apply`** (dựng Cloud SQL PG16, Secret Manager, 2 GCS Buckets, 3 Service Accounts, Cloud Run v2, Monitoring Dashboard, Uptime Check, 5xx Alert và Budget Alert).
5. **Khởi tạo schema, dữ liệu mẫu & kiểm chứng Backup/Restore qua Cloud Run Job (`coursehub-cloud-db-ops`):**
   ```bash
   # Tạo secret mật khẩu demo (không đưa lên Git)
   gcloud secrets create coursehub-cloud-seed-password --project=<PROJECT_ID> --replication-policy=automatic
   printf 'StrongPass-%s!' "$(openssl rand -hex 6)" | gcloud secrets versions add coursehub-cloud-seed-password --project=<PROJECT_ID> --data-file=-
   gcloud secrets add-iam-policy-binding coursehub-cloud-seed-password --project=<PROJECT_ID> \
     --member="serviceAccount:coursehub-db-ops@<PROJECT_ID>.iam.gserviceaccount.com" --role="roles/secretmanager.secretAccessor"

   # Deploy & chạy job initialize -> backup -> restore
   gcloud run jobs deploy coursehub-cloud-db-ops --project=<PROJECT_ID> --region=asia-southeast1 \
     --image=asia-southeast1-docker.pkg.dev/<PROJECT_ID>/coursehub/coursehub-db-tools:v1.0 \
     --service-account=coursehub-db-ops@<PROJECT_ID>.iam.gserviceaccount.com \
     --set-cloudsql-instances=<PROJECT_ID>:asia-southeast1:coursehub-cloud-pg16 \
     --set-secrets="DATABASE_URL=coursehub-cloud-database-url:latest,SEED_DEMO_PASSWORD=coursehub-cloud-seed-password:latest" \
     --set-env-vars="DB_APP_USER=coursehub,DB_BACKUP_BUCKET=<PROJECT_ID>-coursehub-cloud-backups"
   gcloud run jobs execute coursehub-cloud-db-ops --project=<PROJECT_ID> --region=asia-southeast1 --update-env-vars="DB_OPERATION=initialize" --wait
   ```

---

## 7. Các biến môi trường cần cấu hình
Xem mẫu đầy đủ tại [.env.example](.env.example):

| Biến | Mô tả | Giá trị mẫu |
| :--- | :--- | :--- |
| `PORT` | Cổng lắng nghe HTTP của ứng dụng | `8080` |
| `NODE_ENV` | Môi trường vận hành (`development` / `production` / `test`) | `production` |
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL 16 (Unix socket trên Cloud Run) | `postgresql://user:pass@host:5432/coursehub` |
| `JWT_SECRET` | Khóa bí mật ký xác thực JWT (>= 16 ký tự) | `replace_with_strong_random_secret_min_32_chars` |
| `STORAGE_BUCKET` | Tên Private GCS Bucket lưu bài nộp | `coursehub-submissions-bucket` |
| `STORAGE_MODE` | Chế độ lưu trữ (`gcs` hoặc `memory` chỉ cho local/test) | `gcs` (tự bật khi chạy Cloud Run) |
| `MAX_UPLOAD_MB` | Giới hạn dung lượng file tối đa (MB) | `10` |
| `CORS_ORIGIN` | Danh sách origin cho phép (cách nhau dấu `,`; trống = same-origin ở prod) | `http://localhost:5173` |
| `PGSSLMODE` | Bật SSL khi kết nối DB qua TCP bên ngoài | `require` |
| `SEED_DEMO_PASSWORD` | Mật khẩu 2 tài khoản demo (chỉ dùng khi chạy `seed-demo.cjs` / job `initialize`) | *(để trống trong Git)* |
| `VITE_API_BASE_URL` | Gốc API cho Vite dev/build (trống = gọi cùng nguồn) | `""` |

---

## 8. Cách kiểm thử & Xem log
- **Unit tests Backend (12/12 PASS):** `cd backend && npm test`
- **Kiểm thử E2E (T1, T2, T3 + upload GCS thật, T5, T6):**
  ```bash
  BASE_URL=https://coursehub-cloud-gysvbddtla-as.a.run.app \
  SEED_DEMO_PASSWORD="<from-secret-manager>" \
  VERIFY_FILE_UPLOAD=true \
  node tests/verify-e2e.mjs
  ```
- **Kiểm thử tải k6 (20 → 50 → 100 VU — P95 `97.45 ms`, lỗi `0.00%`):**
  ```bash
  docker run --rm -i -e BASE_URL=https://coursehub-cloud-gysvbddtla-as.a.run.app -e AUTH_TOKEN="<jwt>" \
    grafana/k6 run - < tests/load/k6-deadline-rush.js
  ```
- **Xem log JSON trên Cloud Logging (T7):**
  ```bash
  gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="coursehub-cloud"' \
    --project=coursehub-cloud-202612 --limit=20
  ```
- Kết quả kiểm thử chi tiết được lưu tại [docs/test-results.md](docs/test-results.md).

---

## 9. Cách tạm dừng tiết kiệm chi phí & Xóa toàn bộ tài nguyên Cloud (Sau khi chấm)
```bash
# Kiểm tra toàn bộ 7 nhóm tài nguyên đang bật
./terraform/scripts/cost-control.sh status coursehub-cloud-202612

# Tạm tắt Cloud SQL ngoài giờ chấm bài (giảm gần như toàn bộ chi phí)
./terraform/scripts/cost-control.sh pause-db coursehub-cloud-202612

# Bật lại trước buổi chấm và tự retry /health
./terraform/scripts/cost-control.sh resume-db coursehub-cloud-202612 coursehub-cloud-pg16 https://coursehub-cloud-gysvbddtla-as.a.run.app

# Sau khi chấm xong: xóa toàn bộ tài nguyên Terraform (nhớ xóa thêm Cloud Run Job & secret tạo ngoài TF nếu có)
gcloud run jobs delete coursehub-cloud-db-ops --project=coursehub-cloud-202612 --region=asia-southeast1 --quiet
gcloud secrets delete coursehub-cloud-seed-password --project=coursehub-cloud-202612 --quiet
./terraform/scripts/cost-control.sh destroy-all coursehub-cloud-202612
```
