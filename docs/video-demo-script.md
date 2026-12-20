# Kịch bản Video Demo (5–7 phút) — CourseHub Cloud

> **Thời lượng mục tiêu:** `6 phút 15 giây` (nằm đúng khoảng **5–7 phút** theo Mục 7 đề bài).  
> **URL quay trực tiếp:** `https://coursehub-cloud-gysvbddtla-as.a.run.app`  
> **Quy tắc bảo mật khi quay:** **TUYỆT ĐỐI KHÔNG** để lộ mật khẩu demo, JWT token, `DATABASE_URL` đầy đủ, file `.env`, `terraform.tfvars` hay `terraform.tfstate` trên màn hình quay. Chuẩn bị sẵn cửa sổ trình duyệt ẩn danh đã mở URL và 1 tab Cloud Console.

---

## Phân vai trình bày cho 5 thành viên (TV1–TV5)

| Mốc thời gian | Người nói | Màn hình / Thao tác | Nội dung trình bày ngắn gọn |
| :---: | :---: | :--- | :--- |
| **0:00 – 0:55** | **TV1** (Nhóm trưởng & Cloud) | Slide 1–3 (`docs/Slide_CourseHub_Cloud.html`) + tab `docs/architecture.png` | Giới thiệu đề tài **CourseHub Cloud**, lý do chọn **GCP (`asia-southeast1` Singapore)**, kiến trúc 3 tầng (Cloud Run v2 + Cloud SQL PG16 + 2 Private GCS Buckets + Secret Manager + Observability). |
| **0:55 – 2:00** | **TV3** (Frontend & UX) | Trình duyệt mở `https://coursehub-cloud-gysvbddtla-as.a.run.app` | Mở **URL HTTPS công khai (T1)**, nhấn mạnh biểu tượng ổ khóa SSL. Giới thiệu giao diện responsive, tìm kiếm **Ctrl+K** tiếng Việt không dấu, chuyển sang màn hình **Đăng nhập**. |
| **2:00 – 3:15** | **TV2** (Backend & Security) | Trình duyệt đăng nhập `student@coursehub.demo` & `instructor@coursehub.demo` + tab `/health` | **Đăng nhập thật (T2)** nhận JWT. Demo **lọc `?status=pending` / `?status=completed`**, nộp bài PDF ≤ 10 MB lên **private GCS**, thử sửa bài lỗi định dạng/quá hạn để thấy **HTTP 400 (T6)** không crash. Mở `/health` (**T5**) trả `HTTP 200` (`database: connected`). Đăng nhập Giảng viên tạo/sửa/xóa bài tập (**T3**). |
| **3:15 – 4:25** | **TV4** (DB, Docker & CI/CD) | Terminal / GitHub Actions tab | Giới thiệu `Dockerfile` multi-stage (`runtime` 214 MB non-root + `db-tools` 569 MB), `ci-cd.yml` xanh trên GitHub, mở **Cloud SQL PG16** xác nhận không mở `5432` công khai và **Backup & Restore** khớp **100% SHA-256** trong GCS bucket `coursehub-cloud-202612-coursehub-cloud-backups`. |
| **4:25 – 5:30** | **TV1** (Observability & Cost) | Cloud Logging + Monitoring Dashboard + Billing Budget | Mở **Cloud Logging (T7)** lọc `jsonPayload.path="/health"` và `jsonPayload.status>=400`. Mở **Dashboard 5 chỉ số** (CPU, RAM, Requests, 4xx/5xx, Latency P95). Mở **Budget Alert** `250.000 VND/tháng` (50%/80%/100%) và nêu chi phí ước tính. |
| **5:30 – 6:15** | **TV5** (QA, Load Test & Kết luận) | Slide kết quả `k6` + terminal `cost-control.sh` | Trình bày kết quả **T4 (restart revision vẫn giữ nguyên dữ liệu)**, **k6 100 VU** (`20.193` req, `0,00%` lỗi, **P95 `97,45 ms`**), tổng kết Checklist 11 tiêu chí và giới thiệu lệnh `cost-control.sh destroy-all` dọn sạch tài nguyên sau khi chấm. |

---

## Checklist trước khi bấm nút Quay (30 giây)
1. Cỡ chữ terminal `>= 16pt`, phóng to trình duyệt `110%` để người xem dễ đọc.
2. Đăng nhập sẵn Cloud Console ở 3 tab: **Cloud Run → `coursehub-cloud`**, **Cloud Logging**, **Cloud Monitoring Dashboard**.
3. Che/tắt thông báo máy tính và không bao giờ chạy lệnh `gcloud secrets versions access` hoặc `cat terraform.tfvars` lúc đang quay.
4. Xuất video định dạng `.mp4` (1080p, 30 fps) và đặt tên `CourseHub_Cloud_Demo_v1.0.mp4`.
