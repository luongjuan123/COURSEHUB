# Kết quả Kiểm thử Sau Triển khai (T1–T7) & Load Test (Owned by TV5)

> Thực hiện trực tiếp trên **URL HTTPS công khai** sau khi triển khai GCP Cloud Run v2 + Cloud SQL PostgreSQL 16 + Google Cloud Storage (`asia-southeast1`).
> **Lưu ý bảo mật:** Không lưu mật khẩu, JWT token, connection string hay access key trong tài liệu. Để lấy mật khẩu demo phục vụ chấm bài (không đưa lên Git), dùng Secret Manager: `gcloud secrets versions access latest --secret=coursehub-cloud-seed-password --project=coursehub-cloud-202612`.

---

## 1. Ma trận kiểm thử bắt buộc (T1 – T7)

- **Ngày thực hiện:** `20/12/2026`
- **GCP Project:** `coursehub-cloud-202612` (`asia-southeast1` — Singapore)
- **Public URL:** `https://coursehub-cloud-gysvbddtla-as.a.run.app`
- **Phiên bản Image / Tag:** `asia-southeast1-docker.pkg.dev/coursehub-cloud-202612/coursehub/coursehub-cloud:v1.0`
- **Revision sau kiểm thử T4:** `coursehub-cloud-00002-m9d`
- **Script tự động:** `tests/verify-e2e.mjs` (đã chạy live với `VERIFY_FILE_UPLOAD=true`)

| Mã | Tình huống kiểm thử | Thao tác thực hiện cụ thể | Kết quả mong đợi | Trạng thái | Minh chứng |
| :-: | :--- | :--- | :--- | :-: | :--- |
| **T1** | Mở URL công khai | `GET https://coursehub-cloud-gysvbddtla-as.a.run.app/` qua HTTPS HTTP/2 | Trang web SPA hiển thị bình thường (`HTTP 200`, có `<div id="root">`, header HSTS/nosniff/DENY) | `[x] Đạt` | `tests/verify-e2e.mjs`: `[PASS] T1` (`HTTP/2 200`) |
| **T2** | Đăng ký và đăng nhập | Đăng ký SV mới (xác nhận server ép `role='STUDENT'`), đăng nhập SV mới + 2 tài khoản demo (`instructor@coursehub.demo`, `student@coursehub.demo`) | Cấp JWT hợp lệ, demo SV thấy `2 completed / 4 pending` | `[x] Đạt` | `tests/verify-e2e.mjs`: `[PASS] T2` |
| **T3** | Thêm, sửa, xóa dữ liệu | Giảng viên CRUD bài tập; SV nộp URL, kiểm tra chặn sửa chéo (403), **upload PDF thật lên GCS**, kiểm tra bộ lọc `?status=completed` / `?status=pending`, xóa bài nộp & dọn dữ liệu test | Dữ liệu khớp trên API, Cloud SQL PostgreSQL 16 và Private GCS Bucket | `[x] Đạt` | `tests/verify-e2e.mjs`: `[PASS] T3` (`file_key`: `submissions/assignment_7/student_3_1797732893995.pdf`) |
| **T4** | Khởi động lại ứng dụng | Triển khai revision Cloud Run mới (`coursehub-cloud-00002-m9d`, biến `RESTART_VERIFIED_AT`) và kiểm tra lại dữ liệu | Toàn bộ 10 tuần học, 6 bài tập và 2 bài nộp demo còn nguyên 100% | `[x] Đạt` | `weeks=10, completed=2, pending=4`, `/health` trả `HTTP 200` |
| **T5** | Gọi `/health` | `curl -i https://coursehub-cloud-gysvbddtla-as.a.run.app/health` | Trả về `HTTP/2 200` kèm JSON `status="ok"`, `database="connected"` | `[x] Đạt` | `{"status":"ok","service":"coursehub-backend","database":"connected","timestamp":"2026-12-20T02:10:22.125Z"}` |
| **T6** | Gửi dữ liệu không hợp lệ | Gửi email sai (`400`), `?status=bogus` (`400`), SV gọi route GV (`403`), JSON lỗi (`400`), file `.pdf` giả mạo magic bytes (`400`) | Trả về mã HTTP 4xx phù hợp, không crash, `/health` vẫn `200` | `[x] Đạt` | `tests/verify-e2e.mjs`: `[PASS] T6` |
| **T7** | Xem log trên Cloud | Truy vấn `gcloud logging read` lọc `jsonPayload.path="/health"` và `jsonPayload.status>=400` trên Cloud Run `coursehub-cloud` | Tìm thấy log JSON có `severity`, `method`, `path`, `status`, `latency_ms` cho cả `/health` và lỗi T6 | `[x] Đạt` | `INFO GET /health 200 (4.19ms)`, `WARNING POST /api/v1/submissions 400`, `WARNING POST /api/v1/syllabus 403`, `WARNING POST /api/v1/auth/login 400`, `WARNING GET /api/v1/assignments 400` |

---

## 2. Kết quả Kiểm thử tải k6 (+0,25 điểm)
- **Kịch bản:** `tests/load/k6-deadline-rush.js` (`20 → 50 → 100 VU` trong `3m0s` trên URL HTTPS công khai với JWT sinh viên thật).
- **Endpoints kiểm thử:** `GET /health`, `GET /api/v1/syllabus`, `GET /api/v1/assignments?status=pending`.

| Chỉ số | Giá trị đo được | Ngưỡng / Ghi chú |
| :--- | :--- | :--- |
| Tổng số request (`http_reqs`) | `20,193` | `6,731` iterations, `20,193 / 20,193` checks (`100.00%`) |
| Thời gian phản hồi trung bình (`avg`) | `82.59 ms` | `min=61.87 ms`, `med=81.16 ms`, `max=264.99 ms` |
| Phân vị P95 (`http_req_duration p(95)`) | `97.45 ms` | **Đạt** (mục tiêu `< 1500 ms`) |
| Thông lượng (`http_reqs/s`) | `111.88 req/s` | `50 MB` nhận, `2.1 MB` gửi |
| Tỷ lệ lỗi (`http_req_failed`) | `0.00%` | **Đạt** (`0` lỗi / `20,193` request; mục tiêu `< 5%`) |
| Mức giám sát Cloud Monitoring | Dashboard 5 chỉ số hoạt động | `projects/567183848273/dashboards/a587166c-123a-49b6-8080-360316bf458a` |

---

## 3. Kiểm chứng Sao lưu & Khôi phục Database (+0,25 điểm)

### 3.1. Logical Backup/Restore (`pg_dump` / `pg_restore` qua Cloud Run Job `coursehub-cloud-db-ops`)
- **Object Backup trên Private GCS Bucket:** `gs://coursehub-cloud-202612-coursehub-cloud-backups/backups/verify-20261220T021450Z.dump` (`32,978 bytes`)
- **Thời điểm Backup:** `2026-12-20T02:15:17Z`
- **Thời điểm Restore & đối chiếu vào DB cô lập `coursehub_restore_test`:** `2026-12-20T02:15:33Z`

| Bảng | Số dòng (Backup) | Số dòng (Restore) | SHA-256 Fingerprint khớp 100% |
| :--- | :-: | :-: | :-: |
| `users` | `3` | `3` | `605cf86dbed14768aa6d43b2817e3f346f825f3cac2042df219a614eae56a15e` (`[x] Khớp`) |
| `syllabus_weeks` | `10` | `10` | `7fc442391292456866f5049b668c00b3ff9edf999cc7d4f65c853b60daa9c77c` (`[x] Khớp`) |
| `assignments` | `6` | `6` | `92abce0212a4543ce1ee280845443e5ac3bd2b8c1674508fb029c856fefe5085` (`[x] Khớp`) |
| `submissions` | `2` | `2` | `bb56c34bd7fcccc8c5c5298061a2632e44604ece9290bb4e494080722a89f0b1` (`[x] Khớp`) |

- **Kết quả:** `[x] Dữ liệu & sequence quay lại toàn vẹn 100%` (kèm kiểm chứng local `verify-stack.sh` và `21/21` test của TV4).

### 3.2. Managed Cloud SQL On-Demand Backup
- **Instance:** `coursehub-cloud-pg16` (`POSTGRES_16`, `asia-southeast1`)
- **Backup ID:** `1797732976379` (`2026-12-20T02:16:16.379+00:00`, `STATUS = SUCCESSFUL`)
- **Automated Daily Backup:** Bật sẵn (giữ 7 bản gần nhất trong `terraform/database.tf`).

---

## 4. Kiểm chứng Docker Local & Unit Tests
- `backend/tests/api.test.js`: `12/12 PASS` (`node --test tests/*.test.js`).
- `frontend`: `vite build` thành công (`698 ms`, không cảnh báo/lỗi).
- `.github/workflows/scripts/verify-stack.sh coursehub-cloud:v1.0`: `PASS` (schema, seed idempotent, demo accounts `5/5`, static SPA, `/api/v1/unknown-route` `404`, non-root user, restart persistence, PG16 backup/restore, `/health` `503` khi DB dừng).
- `.github/workflows/scripts/test_*.py`: `21/21 OK`; `check_tracked_files.py`: `PASS`.
- `terraform validate` & `terraform fmt -check -recursive`: `PASS`.
