-- ==============================================================================
-- CourseHub Cloud — Seed Data Idempotent (Owned by TV4)
-- ==============================================================================
-- Khởi tạo sẵn:
--   - 10 tuần học Cloud Computing theo phong cách Stanford Syllabus
--   - 6 bài tập thực hành phân bổ qua các tuần
--   - Ghi chú khởi tạo 2 tài khoản demo (không hardcode mật khẩu thật trong Git)
-- ==============================================================================

BEGIN;
-- Serialize seed runs without changing the API's table schema.
LOCK TABLE syllabus_weeks, assignments IN SHARE ROW EXCLUSIVE MODE;

INSERT INTO syllabus_weeks (week_number, title, description, slide_url)
VALUES
  (1, 'Tuần 1: Tổng quan Cloud Computing & Kiến trúc 3 tầng', 'Giới thiệu mô hình IaaS, PaaS, SaaS và thiết kế kiến trúc CourseHub Cloud.', 'https://example.com/slides/week-01'),
  (2, 'Tuần 2: REST API, Xác thực JWT & Phân quyền', 'Xây dựng API chuẩn REST, hash mật khẩu bcrypt và phân quyền Instructor/Student.', 'https://example.com/slides/week-02'),
  (3, 'Tuần 3: Cơ sở dữ liệu Quan hệ & Managed PostgreSQL', 'Thiết kế schema 4 bảng, toàn vẹn dữ liệu và kết nối Cloud Database.', 'https://example.com/slides/week-03'),
  (4, 'Tuần 4: Đóng gói ứng dụng với Multi-stage Docker', 'Tối ưu image với Alpine, non-root user, .dockerignore và Docker Compose.', 'https://example.com/slides/week-04'),
  (5, 'Tuần 5: Triển khai Compute Serverless & Object Storage', 'Triển khai container lên Cloud Run/ECS và lưu file bài nộp lên GCS/S3.', 'https://example.com/slides/week-05'),
  (6, 'Tuần 6: Bảo mật Cloud, Secret Manager & HTTPS', 'Nguyên tắc Least Privilege IAM, Firewall/Security Group và tên miền HTTPS.', 'https://example.com/slides/week-06'),
  (7, 'Tuần 7: Observability — Structured Logging & Monitoring', 'Xuất log JSON, theo dõi CPU/RAM/HTTP Error và thiết lập Budget Alert.', 'https://example.com/slides/week-07'),
  (8, 'Tuần 8: CI/CD tự động & Infrastructure as Code (Terraform)', 'Pipeline GitHub Actions và khai báo hạ tầng tái lập bằng Terraform.', 'https://example.com/slides/week-08'),
  (9, 'Tuần 9: Backup/Restore DB & Kiểm thử tải (Load Testing)', 'Kiểm chứng sao lưu khôi phục dữ liệu và đo độ trễ P95 với k6.', 'https://example.com/slides/week-09'),
  (10, 'Tuần 10: Bảo vệ đồ án & Dọn sạch tài nguyên Cloud', 'Tổng duyệt 11 tiêu chí, demo hệ thống trực tiếp và terraform destroy.', 'https://example.com/slides/week-10')
ON CONFLICT (week_number) DO NOTHING;

-- Chỉ thêm bài mẫu còn thiếu; giữ nguyên bài tập và hạn nộp đã tồn tại.
INSERT INTO assignments (week_id, title, description, due_date, status)
SELECT sw.id, v.title, v.description, v.due_date, v.status
FROM (
  VALUES
    (1, 'Lab 01 — Khởi tạo Git Repo & Chống Conflict', 'Thiết lập nhánh, .gitignore, .env.example và xác nhận vai trò TV1–TV5.', NOW() + INTERVAL '7 days', 'OPEN'),
    (2, 'Lab 02 — Xây dựng API Auth & Syllabus', 'Hoàn thiện endpoint /health, /api/v1/auth/* và CRUD Syllabus.', NOW() + INTERVAL '14 days', 'OPEN'),
    (4, 'Lab 03 — Đóng gói Docker Multi-stage v1.0', 'Build image chạy độc lập trên tối thiểu 2 máy khác nhau.', NOW() + INTERVAL '28 days', 'OPEN'),
    (5, 'Lab 04 — Triển khai MVP lên Cloud Run / ECS', 'Cung cấp URL HTTPS công khai và kiểm thử kết nối Managed DB.', NOW() + INTERVAL '35 days', 'OPEN'),
    (7, 'Lab 05 — Thiết lập Logging, Monitoring & CI/CD', 'Chụp minh chứng Dashboard 4 chỉ số và chạy thành công GitHub Actions.', NOW() + INTERVAL '49 days', 'OPEN'),
    (9, 'Lab 06 — Kiểm thử tải k6 & Backup/Restore DB', 'Thực hiện test T1–T7 và báo cáo phân vị P95 dưới 100 VU.', NOW() + INTERVAL '63 days', 'OPEN')
) AS v(week_num, title, description, due_date, status)
JOIN syllabus_weeks sw ON sw.week_number = v.week_num
WHERE NOT EXISTS (
  SELECT 1 FROM assignments a
  WHERE a.week_id = sw.id AND a.title = v.title
);

COMMIT;

-- ==============================================================================
-- GHI CHÚ QUAN TRỌNG VỀ 2 TÀI KHOẢN DEMO (TV4 + TV2 phối hợp hoàn thiện ở Tuần 2):
--   Không hardcode mật khẩu thật trong file SQL đẩy lên Git!
--   Chạy `node db/seed-demo.cjs` từ backend sau khi nạp schema và seed.sql.
--   Script đọc DATABASE_URL và SEED_DEMO_PASSWORD từ biến môi trường, băm bằng
--   bcrypt; không ghi đè tài khoản/bài nộp đã tồn tại. Không chạy tự động khi app lên.
--     1. Giảng viên: instructor@coursehub.demo (role: 'INSTRUCTOR')
--     2. Sinh viên:  student@coursehub.demo    (role: 'STUDENT')
--   Cùng 2 bản ghi mẫu trong bảng `submissions` (2 Đã nộp, 4 Chưa nộp)
--   để giảng viên mở URL là kiểm thử được ngay bộ lọc Chưa nộp / Đã nộp.
-- ==============================================================================
