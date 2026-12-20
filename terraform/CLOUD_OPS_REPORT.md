# Tư liệu Báo cáo Phần Hạ tầng Cloud, Bảo mật, Giám sát & Chi phí (TV1)

> Tài liệu này tổng hợp đầy đủ nội dung các phần do **TV1** phụ trách để TV5 đưa vào **Báo cáo PDF (10–20 trang)** và **Slide thuyết trình** ở Tuần 9.

---

## 1. Lựa chọn Nền tảng & Region (`asia-southeast1` — Singapore)
Nhóm lựa chọn **Google Cloud Platform (GCP)** triển khai tại Region **Singapore (`asia-southeast1`)** dựa trên 3 cơ sở kỹ thuật:
1. **Độ trễ mạng thấp tới người dùng tại Việt Nam:** Thời gian phản hồi (RTT) trung bình từ Hà Nội / TP.HCM tới `asia-southeast1` đạt khoảng **35–50 ms**, đảm bảo thao tác tải trang Syllabus và upload file bài nộp PDF/ZIP diễn ra mượt mà.
2. **Đầy đủ dịch vụ Cloud Managed & Serverless:** GCP cung cấp đồng bộ Cloud Run v2 (tự co giãn về 0 khi nhàn rỗi), Cloud SQL for PostgreSQL 16, Google Cloud Storage (Private Bucket), Secret Manager, Artifact Registry và Cloud Logging/Monitoring trong cùng một hệ sinh thái IAM thống nhất.
3. **Tối ưu chi phí & Credit sinh viên:** Cloud Run nằm trọn trong hạn mức miễn phí (2 triệu request/tháng); chi phí phát sinh chủ yếu đến từ Cloud SQL (`db-f1-micro`), có thể chủ động tạm dừng ngoài giờ chấm để giảm chi phí thực tế về mức tối thiểu.

---

## 2. Kiến trúc 3 tầng & Luồng dữ liệu thực tế
Sơ đồ kiến trúc thực tế được lưu tại [../docs/architecture.png](../docs/architecture.png), khớp 100% với hạ tầng khai báo bằng Terraform trong `terraform/`:
1. **Luồng truy cập Web & Xác thực:** Người dùng (Giảng viên/Sinh viên) truy cập qua **HTTPS (cổng 443)** qua Google Front End (chứng chỉ SSL quản lý tự động) tới dịch vụ **Cloud Run v2** (`coursehub-cloud`, cổng container `8080`, 1 vCPU, 512 MiB RAM, autoscaling `0 → 5`). Backend xác thực Bearer JWT và ghi log JSON có cấu trúc cho mọi request.
2. **Luồng dữ liệu có cấu trúc (PostgreSQL 16):** Cloud Run kết nối tới **Cloud SQL (`db-f1-micro`, 10 GB SSD)** thông qua **Cloud SQL Auth Proxy Unix socket (`/cloudsql/...`)** được mã hóa TLS và xác thực IAM (`roles/cloudsql.client`). Không mở cổng `5432` ra Internet công khai.
3. **Luồng nộp file bài tập (Object Storage):** Backend kiểm tra định dạng (`.pdf`, `.zip`) và dung lượng (tối đa `10 MB`), đẩy file trực tiếp lên **Cloud Storage Private Bucket** theo khóa `submissions/assignment_<id>/student_<id>_<timestamp>.<ext>` và chỉ lưu `file_key` vào PostgreSQL. Dữ liệu và file bền vững 100% khi khởi động lại container (Test T4).
4. **Luồng giám sát tập trung (Observability):** Toàn bộ `stdout/stderr` JSON log được Cloud Logging tự động thu thập; Cloud Monitoring theo dõi 5 chỉ số trên Dashboard cùng Uptime Check kiểm tra `/health` mỗi 60 giây.

---

## 3. Chính sách Bảo mật & Quản lý Quyền truy cập
1. **Thu hẹp bề mặt mạng:** Cloud Run chỉ nhận lưu lượng HTTP/HTTPS qua cổng 80/443 (chuyển hướng HTTPS tự động). Cloud SQL **không khai báo `authorized_networks` công khai (`0.0.0.0/0:5432`)**, chỉ cho phép kết nối nội bộ qua Cloud SQL Auth Proxy. Private Bucket bật `public_access_prevention = "enforced"` và `uniform_bucket_level_access = true`.
2. **Quản lý bí mật an toàn:** `DATABASE_URL`, mật khẩu DB và `JWT_SECRET` được sinh tự động bằng `random_password` và lưu trên **Google Secret Manager**, tiêm vào container dưới dạng biến môi trường khi runtime; tuyệt đối không chứa trong Git hay Docker image layer.
3. **MFA & Nguyên tắc Đặc quyền tối thiểu (Least Privilege):**
   - Tài khoản Google Owner bật **MFA**, chỉ dùng để khởi tạo Project và phân quyền IAM.
   - Tách riêng 2 Service Account:
     - `coursehub-runtime`: chỉ có `roles/cloudsql.client`, `roles/logging.logWriter`, `roles/monitoring.metricWriter`, `roles/storage.objectAdmin` (chỉ trên 1 bucket bài nộp) và `roles/secretmanager.secretAccessor` (chỉ trên 2 secret `coursehub-cloud-database-url` và `coursehub-cloud-jwt-secret`).
     - `coursehub-deployer` (CI/CD): chỉ có `roles/artifactregistry.writer`, `roles/run.developer` và `roles/iam.serviceAccountUser` trên riêng `coursehub-runtime`.

---

## 4. Thiết lập Giám sát (Observability)
- **Structured JSON Logging:** Mọi HTTP request xuất log JSON (`timestamp`, `method`, `path`, `status`, `latency_ms`), cho phép truy vấn chính xác request `/health` và lỗi HTTP 400 trong Test T7.
- **Cloud Monitoring Dashboard:** Theo dõi liên tục **5 chỉ số** (vượt yêu cầu tối thiểu 1 metric):
  1. Tỷ lệ sử dụng CPU (`run.googleapis.com/container/cpu/utilizations`)
  2. Tỷ lệ sử dụng RAM (`run.googleapis.com/container/memory/utilizations`)
  3. Tổng số HTTP Request theo phút (`run.googleapis.com/request_count`)
  4. Số lượng lỗi HTTP `4xx` và `5xx`
  5. Độ trễ phản hồi phân vị `P95` (`run.googleapis.com/request_latencies`)
- **Uptime Check & Alerting:** Kiểm tra HTTPS `GET /health` mỗi `60s` và cảnh báo email khi lỗi `5xx` vượt ngưỡng `5` lần trong `5 phút`.

---

## 5. Dự toán Chi phí Vận hành 1 Tháng & Quy trình Dọn Tài nguyên

**Giả định ước tính:** Lớp học gồm 60 sinh viên và 2 giảng viên; tổng lượng truy cập ~15.000 lượt gọi API/tháng; dung lượng cơ sở dữ liệu < 1 GB; tổng dung lượng file nộp bài < 2 GB; triển khai tại Region Singapore (`asia-southeast1`).

| Thành phần Cloud | Cấu hình giả định | Chi phí ước tính/tháng (USD) | Ghi chú tối ưu chi phí |
| :--- | :--- | :---: | :--- |
| **Compute (Cloud Run v2)** | 512 MiB RAM, 1 vCPU, 15.000 request/tháng, scale min `0` | **0,00 USD** | Nằm trọn trong hạn mức miễn phí 2 triệu request/tháng |
| **Database (Cloud SQL PG 16)** | `db-f1-micro`, 10 GB PD-SSD, Automated Backup | **9,50 – 14,00 USD** | Tắt instance (`activation-policy=NEVER`) ngoài giờ chấm bài để tối ưu |
| **Object Storage (GCS)** | 2 bucket riêng (bài nộp + backup DB), 2 GB Standard + 5 GB egress | **0,05 – 0,50 USD** | Giới hạn dung lượng tối đa 10 MB/file, lifecycle xóa bản cũ sau 30 ngày |
| **Logging, Monitoring & Secrets** | < 5 GB log/tháng, 3 secrets trong Secret Manager | **0,00 – 0,20 USD** | Nằm trong hạn mức miễn phí hằng tháng |
| **Tên miền tùy chỉnh (tùy chọn)** | Tên miền sinh viên (`.me` / `.tech` / `.id.vn`) | **0,00 – 1,00 USD** | Miễn phí năm đầu qua GitHub Student Developer Pack |
| **Tổng cộng dự kiến** | **Vận hành liên tục 24/7 trong 30 ngày** | **9,55 – 15,70 USD** | **Thực tế trả ~0–3 USD** nếu dùng Credit + tắt DB ngoài giờ |

- **Budget Alert:** Thiết lập 3 ngưỡng cảnh báo **50% (5 USD)**, **80% (8 USD)** và **100% (10 USD)** gửi thông báo qua email nhóm trưởng.
- **Quy trình dọn sạch tài nguyên sau khi chấm (Tuần 10):** Chạy `./terraform/scripts/cost-control.sh destroy-all <PROJECT_ID>` để xóa toàn bộ Cloud Run, Cloud SQL, GCS Bucket, Artifact Registry, Secret Manager và xác minh không còn tài nguyên tính phí (IP tĩnh, Disk, Compute).
