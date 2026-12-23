# Đặc tả Hợp đồng API & Cơ sở dữ liệu (Single Source of Truth)

> **Cảnh báo chống conflict:** Tài liệu này là **nguồn chân lý duy nhất** cho Frontend (TV3), Backend (TV2), Database (TV4) và QA (TV5).
> Không tự ý đổi tên route, query param hay JSON field nếu chưa thống nhất qua PR riêng cho file này.

---

## 1. Quy ước chung
- **Định dạng:** JSON (`Content-Type: application/json`), riêng nộp file bài tập dùng `multipart/form-data`.
- **Tiền tố API:** `/api/v1` (duy nhất `GET /health` đặt ở root `/health`).
- **Xác thực:** Header `Authorization: Bearer <access_token>`.
- **Vai trò (`role`):** `STUDENT` | `INSTRUCTOR`.
- **Định dạng lỗi chuẩn (HTTP 4xx/5xx):**
  ```json
  {
    "error": "ERROR_CODE",
    "message": "Mô tả lỗi rõ ràng cho người dùng / client"
  }
  ```

---

## 2. Giới hạn upload file bài nộp (Object Storage)
- **Định dạng cho phép:** `.pdf`, `.zip`.
- **Dung lượng tối đa:** `10 MB` (`MAX_UPLOAD_MB=10`).
- **Quy ước khóa lưu trữ trên GCS/S3 (`file_key`):**
  `submissions/assignment_<assignment_id>/student_<student_id>_<timestamp>.<ext>`
- Tuyệt đối không lưu file bài nộp lâu dài trên ổ đĩa cục bộ của container.

---

## 3. Danh sách 15 REST Endpoints chuẩn

| # | Method | Endpoint | Quyền | Mã HTTP chuẩn | Mô tả |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | `GET` | `/health` | Công khai | `200`, `503` | Chạy `SELECT 1` kiểm tra kết nối PostgreSQL |
| 2 | `POST` | `/api/v1/auth/register` | Công khai | `201`, `400`, `409` | Đăng ký tài khoản `STUDENT` mới (mật khẩu >= 8 ký tự, email hợp lệ) |
| 3 | `POST` | `/api/v1/auth/login` | Công khai | `200`, `401` | Xác thực email/mật khẩu, trả về JWT `access_token` và `user` |
| 4 | `GET` | `/api/v1/courses` | Đăng nhập | `200` | Lấy danh sách môn học kèm số tuần học, tổng bài tập và số bài đã nộp |
| 5 | `GET` | `/api/v1/syllabus` | Đăng nhập | `200` | Lấy danh sách tuần học kèm bài tập; hỗ trợ `?course_id=<id>` (mặc định `1`) |
| 6 | `POST` | `/api/v1/syllabus` | `INSTRUCTOR` | `201`, `400`, `403` | Tạo tuần học mới (`course_id` tùy chọn, mặc định `1`) |
| 7 | `PUT` | `/api/v1/syllabus/:id` | `INSTRUCTOR` | `200`, `400`, `403`, `404` | Cập nhật `title`, `description`, `slide_url` |
| 8 | `DELETE` | `/api/v1/syllabus/:id` | `INSTRUCTOR` | `200`, `403`, `404` | Xóa một tuần học |
| 9 | `GET` | `/api/v1/assignments` | Đăng nhập | `200` | Lấy danh sách bài tập; hỗ trợ `?course_id=<id>` (mặc định `1`), `?status=pending` và `?status=completed` |
| 10 | `POST` | `/api/v1/assignments` | `INSTRUCTOR` | `201`, `400`, `403` | Tạo bài tập mới (`week_id`, `title`, `description`, `due_date`) |
| 11 | `PUT` | `/api/v1/assignments/:id` | `INSTRUCTOR` | `200`, `400`, `403`, `404` | Cập nhật thông tin hoặc hạn nộp bài tập |
| 12 | `DELETE` | `/api/v1/assignments/:id` | `INSTRUCTOR` | `200`, `403`, `404` | Xóa bài tập |
| 13 | `POST` | `/api/v1/submissions` | `STUDENT` | `201`, `400`, `403` | Nộp bài mới (upload file <= 10 MB hoặc `submission_url` + `note`) |
| 14 | `PUT` | `/api/v1/submissions/:id` | `STUDENT` | `200`, `400`, `403`, `404` | Cập nhật bài nộp (chỉ chủ sở hữu) |
| 15 | `DELETE` | `/api/v1/submissions/:id` | `STUDENT` | `200`, `403`, `404` | Xóa bài nộp (chuyển trạng thái bài tập về Chưa nộp) |

---

## 4. Payload mẫu cho các luồng chính

### `GET /health`
- **200 OK:**
  ```json
  {
    "status": "ok",
    "service": "coursehub-backend",
    "database": "connected",
    "timestamp": "2026-01-01T00:00:00.000Z"
  }
  ```
- **503 Service Unavailable:**
  ```json
  {
    "status": "error",
    "service": "coursehub-backend",
    "database": "disconnected",
    "timestamp": "2026-01-01T00:00:00.000Z"
  }
  ```

### `POST /api/v1/auth/register` & `POST /api/v1/auth/login`
- **Register Request:** `{ "full_name": "...", "email": "...", "password": "..." }` (tối thiểu 8 ký tự).
- **Login Request:** `{ "email": "...", "password": "..." }`.
- **Login 200 Response:**
  ```json
  {
    "access_token": "<jwt>",
    "user": {
      "id": 1,
      "full_name": "Nguyen Van A",
      "email": "student@coursehub.demo",
      "role": "STUDENT"
    }
  }
  ```

### `GET /api/v1/assignments?status=pending|completed`
- Khi truy vấn cho `STUDENT`, hệ thống `LEFT JOIN submissions` theo `student_id`:
  - `pending`: chưa có bản ghi `submissions` (hoặc `status != 'SUBMITTED'`).
  - `completed`: có bản ghi `submissions` ở trạng thái `'SUBMITTED'`.

---

## 5. Lược đồ Cơ sở dữ liệu PostgreSQL 16 (5 bảng — `backend/db/init.sql`)
1. `courses` (`id`, `code`, `title`, `category`, `description`, `created_at`)
2. `users` (`id`, `full_name`, `email`, `password_hash`, `role`, `created_at`)
3. `syllabus_weeks` (`id`, `course_id`, `week_number`, `title`, `description`, `slide_url`, `updated_at`, `UNIQUE(course_id, week_number)`)
4. `assignments` (`id`, `week_id`, `title`, `description`, `due_date`, `status`, `created_at`)
5. `submissions` (`id`, `assignment_id`, `student_id`, `submission_url`, `file_key`, `note`, `status`, `submitted_at`, `UNIQUE(assignment_id, student_id)`)
