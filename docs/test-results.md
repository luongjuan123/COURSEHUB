# Kết quả Kiểm thử Sau Triển khai (T1–T7) & Load Test (Owned by TV5)

> Thực hiện trực tiếp trên **URL HTTPS công khai** sau khi triển khai Cloud.
> **Lưu ý bảo mật:** Che toàn bộ mật khẩu, JWT token, connection string, access key trước khi lưu ảnh minh chứng.

---

## 1. Ma trận kiểm thử bắt buộc (T1 – T7)

- **Ngày thực hiện:** `____/____/2026`
- **Public URL:** `https://...`
- **Phiên bản Image / Tag:** `v1.0.0`

| Mã | Tình huống kiểm thử | Thao tác thực hiện cụ thể | Kết quả mong đợi | Trạng thái | Minh chứng |
| :-: | :--- | :--- | :--- | :-: | :--- |
| **T1** | Mở URL công khai | Truy cập địa chỉ HTTPS công khai từ trình duyệt ẩn danh | Trang web hiển thị bình thường, chứng chỉ SSL hợp lệ | `[ ] Đạt` | `...` |
| **T2** | Đăng ký và đăng nhập | Đăng ký tài khoản SV mới, đăng xuất và đăng nhập lại (cả SV mới & demo) | Cấp JWT hợp lệ, hiển thị đúng Syllabus & danh sách bài tập | `[ ] Đạt` | `...` |
| **T3** | Thêm, sửa, xóa dữ liệu | Giảng viên CRUD bài tập; SV nộp/sửa/xóa bài nộp & kiểm tra bộ lọc | Dữ liệu khớp trên UI, PostgreSQL và Object Storage | `[ ] Đạt` | `...` |
| **T4** | Khởi động lại ứng dụng | Tạo revision mới hoặc restart hoàn toàn container/VM trên Cloud | Tài khoản, Syllabus, bài tập và file nộp vẫn còn 100% | `[ ] Đạt` | `...` |
| **T5** | Gọi `/health` | `curl -i https://<domain>/health` | Trả về `HTTP 200 OK` kèm JSON trạng thái app & DB | `[ ] Đạt` | `...` |
| **T6** | Gửi dữ liệu không hợp lệ | Gửi sai email, file > 10 MB, hoặc thiếu trường bắt buộc | Trả về `HTTP 400` rõ ràng, ứng dụng không bị crash | `[ ] Đạt` | `...` |
| **T7** | Xem log trên Cloud | Mở Cloud Logging / CloudWatch lọc theo mốc thời gian chạy T5 và T6 | Tìm thấy log JSON của request `/health` và lỗi T6 | `[ ] Đạt` | `...` |

---

## 2. Kết quả Kiểm thử tải k6 (+0,25 điểm)
Kịch bản: `tests/load/k6-deadline-rush.js` (20 → 50 → 100 VU trong 3 phút).

| Chỉ số | Giá trị đo được | Ghi chú |
| :--- | :--- | :--- |
| Thời gian phản hồi trung bình (avg) | `... ms` | |
| Phân vị P95 (`http_req_duration p(95)`) | `... ms` | |
| Thông lượng (`http_reqs/s`) | `... req/s` | |
| Tỷ lệ lỗi (`http_req_failed`) | `... %` | |
| Mức tăng CPU / RAM trên Dashboard | `... % CPU / ... % RAM` | |

---

## 3. Kiểm chứng Sao lưu & Khôi phục Database (+0,25 điểm)
- **Thời điểm tạo bản sao lưu (Backup / `pg_dump`):** `...`
- **Thao tác giả lập mất dữ liệu (trên môi trường test):** `...`
- **Kết quả sau khi khôi phục (Restore):** `[ ] Dữ liệu quay lại toàn vẹn 100%`
