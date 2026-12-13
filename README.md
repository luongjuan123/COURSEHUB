# CourseHub Cloud — Hệ thống Quản lý Syllabus & Nộp Bài tập trên Cloud

> **BẮT BUỘC ĐỌC TRƯỚC KHI BẮT ĐẦU CODE (Dành cho cả 5 thành viên & AI Agent):**
> - Đọc **[NOTE.md](NOTE.md)** để nắm bản đồ sở hữu thư mục (TV1–TV5), quy trình Git chống conflict và bộ quy tắc + prompt khóa phạm vi khi sử dụng AI Agent.
> - Đọc **[AGENTS.md](AGENTS.md)** và **[docs/api-contract.md](docs/api-contract.md)** trước khi tạo nhánh hoặc mở phiên AI Agent mới.

---

## 1. Mô tả Project & Thành viên nhóm
**CourseHub Cloud** là ứng dụng web quản lý học phần trên nền tảng điện toán đám mây kết hợp hai mô hình:
- **Trang Syllabus 10 tuần (phong cách Stanford):** Hiển thị lịch trình học tập 10 tuần, tài liệu/slide và bài tập đính kèm.
- **Không gian Bài tập & Nộp bài (phong cách Google Classroom rút gọn):** Sinh viên đăng nhập, lọc bài tập theo trạng thái **Chưa nộp** / **Đã nộp**, nộp bài (file PDF/ZIP <= 10 MB hoặc URL + ghi chú), cập nhật hoặc xóa bài nộp trước hạn.

**Nhóm thực hiện (5 thành viên):** Xem chi tiết tại [docs/team-roles.md](docs/team-roles.md).

| Vai trò | Thành viên | Phạm vi chính |
| :--- | :--- | :--- |
| **TV1** | `[Điền tên]` | Nhóm trưởng, Cloud/DevOps, Terraform, Observability, Chi phí |
| **TV2** | `[Điền tên]` | Backend API (Node.js/Express), JWT, Validation, `/health` |
| **TV3** | `[Điền tên]` | Frontend & UX (React + Vite) |
| **TV4** | `[Điền tên]` | Database PostgreSQL 16, Seed Data, Docker, CI/CD |
| **TV5** | `[Điền tên]` | QA (T1–T7), Load Test k6, Tài liệu & Báo cáo |

---

## 2. Sơ đồ kiến trúc
- File sơ đồ kiến trúc thực tế: `docs/architecture.png` *(TV1 cập nhật sau khi chốt hạ tầng Cloud).*
- Mô hình 3 tầng: **Frontend (React + Vite)** → **Backend API (Cloud Run / ECS Fargate)** → **Managed PostgreSQL 16 + Private Object Storage (GCS / S3)** + **Cloud Logging & Monitoring**.

---

## 3. Công nghệ & Dịch vụ Cloud sử dụng
- **Frontend:** React 18 + Vite 5
- **Backend:** Node.js 20 + Express + JWT + bcryptjs + Multer
- **Database:** PostgreSQL 16 (Managed Cloud SQL / Amazon RDS)
- **Object Storage:** Google Cloud Storage / Amazon S3 (Private Bucket)
- **Container & CI/CD:** Multi-stage Docker, Docker Compose, GitHub Actions
- **IaC & Load Test:** Terraform, k6
- **Region mục tiêu:** Singapore (`asia-southeast1` trên GCP hoặc `ap-southeast-1` trên AWS)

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
```

Hoặc chạy thủ công từng dịch vụ (chỉ bật PostgreSQL bằng Docker):
```bash
docker compose up db -d
cd backend && npm install && npm run dev
# Terminal mới:
cd frontend && npm install && npm run dev
```

---

## 5. Cách build Docker image
```bash
# Build image production multi-stage
docker build -t coursehub-cloud:v1.0 .

# Chạy container kiểm thử cục bộ
docker run --env-file .env -p 8080:8080 coursehub-cloud:v1.0

# Kiểm tra /health
curl -i http://localhost:8080/health
```

---

## 6. Các bước triển khai lên Cloud
*(TV1 & TV4 điền đầy đủ câu lệnh thực tế của GCP Cloud Run / AWS ECS sau Tuần 5)*
1. Thiết lập dự án Cloud tại Region Singapore (`asia-southeast1` hoặc `ap-southeast-1`), bật MFA và Budget Alert.
2. Tạo Managed PostgreSQL 16 (chỉ cho phép kết nối nội bộ), Private Object Storage Bucket và lưu bí mật trên Secret Manager.
3. Chạy `terraform init && terraform plan && terraform apply` trong thư mục `terraform/`.
4. Build & push Docker image với tag phiên bản lên Artifact Registry / ECR.
5. Triển khai dịch vụ Compute (cổng 80/443), gắn tên miền HTTPS và kiểm chứng `/health`.

---

## 7. Các biến môi trường cần cấu hình
Xem mẫu đầy đủ tại [.env.example](.env.example):

| Biến | Mô tả | Giá trị mẫu |
| :--- | :--- | :--- |
| `PORT` | Cổng lắng nghe HTTP của ứng dụng | `8080` |
| `NODE_ENV` | Môi trường vận hành (`development` / `production`) | `production` |
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL 16 | `postgresql://user:pass@host:5432/coursehub` |
| `JWT_SECRET` | Khóa bí mật ký xác thực JWT | `replace_with_strong_random_secret_min_32_chars` |
| `STORAGE_BUCKET` | Tên Private Bucket lưu file bài nộp | `coursehub-submissions-bucket` |
| `MAX_UPLOAD_MB` | Giới hạn dung lượng file tối đa (MB) | `10` |

---

## 8. Cách kiểm thử & Xem log
- **Kiểm thử sau triển khai (T1–T7):** Thực hiện trên URL công khai và ghi kết quả vào [docs/test-results.md](docs/test-results.md).
- **Kiểm thử tải (k6):**
  ```bash
  k6 run -e BASE_URL=https://<public-domain> -e AUTH_TOKEN=<jwt> tests/load/k6-deadline-rush.js
  ```
- **Xem log:** Backend xuất log JSON có cấu trúc (`timestamp`, `method`, `path`, `status`, `latency_ms`) ra `stdout/stderr`, được Cloud Logging / CloudWatch tự động thu thập.

---

## 9. Cách xóa toàn bộ tài nguyên Cloud (Sau khi chấm)
```bash
cd terraform
terraform destroy
```
*(Kiểm tra lại trên Cloud Console để đảm bảo đã xóa/tắt Compute, Managed Database, IP tĩnh và Disk nhằm tránh phát sinh chi phí).*
