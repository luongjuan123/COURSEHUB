-- ==============================================================================
-- CourseHub Cloud — Seed Data Idempotent (Owned by TV4)
-- ==============================================================================
-- Khởi tạo sẵn:
--   - 4 học phần CNTT (CLOUD-301, WEB-302, SEC-303, ML-304)
--   - 10 tuần học cho mỗi học phần (tổng 40 tuần)
--   - 18 bài tập thực hành (6 CLOUD-301 + 4 WEB-302 + 4 SEC-303 + 4 ML-304)
--   - Ghi chú khởi tạo 2 tài khoản demo (không hardcode mật khẩu thật trong Git)
-- ==============================================================================

BEGIN;
-- Serialize seed runs without changing the API's table schema.
LOCK TABLE courses, syllabus_weeks, assignments IN SHARE ROW EXCLUSIVE MODE;

INSERT INTO courses (code, title, category, description)
VALUES
  (
    'CLOUD-301',
    'Điện toán đám mây',
    'Cloud Computing',
    'Thiết kế kiến trúc 3 tầng, Docker, Serverless, Managed PostgreSQL, Bảo mật & CI/CD.'
  ),
  (
    'WEB-302',
    'Lập trình Web nâng cao',
    'Modern Web Engineering',
    'Kiến trúc frontend hiện đại, React, quản lý state, API hiệu năng cao và tối ưu UX.'
  ),
  (
    'SEC-303',
    'An toàn & Bảo mật thông tin',
    'Information Security',
    'Mật mã học ứng dụng, bảo mật ứng dụng web OWASP, phân quyền IAM và phòng thủ hệ thống.'
  ),
  (
    'ML-304',
    'Học máy & Khoa học dữ liệu',
    'Machine Learning & Data Science',
    'Tiền xử lý dữ liệu, học có giám sát, mạng nơ-ron, đánh giá mô hình và triển khai MLOps.'
  )
ON CONFLICT (code) DO NOTHING;

INSERT INTO syllabus_weeks (course_id, week_number, title, description, slide_url)
SELECT c.id, v.week_number, v.title, v.description, v.slide_url
FROM (
  VALUES
    -- CLOUD-301: Điện toán đám mây (giữ nguyên nội dung gốc)
    ('CLOUD-301', 1, 'Tuần 1: Tổng quan Cloud Computing & Kiến trúc 3 tầng', 'Giới thiệu mô hình IaaS, PaaS, SaaS và thiết kế kiến trúc CourseHub Cloud.', 'https://example.com/slides/week-01'),
    ('CLOUD-301', 2, 'Tuần 2: REST API, Xác thực JWT & Phân quyền', 'Xây dựng API chuẩn REST, hash mật khẩu bcrypt và phân quyền Instructor/Student.', 'https://example.com/slides/week-02'),
    ('CLOUD-301', 3, 'Tuần 3: Cơ sở dữ liệu Quan hệ & Managed PostgreSQL', 'Thiết kế schema 4 bảng, toàn vẹn dữ liệu và kết nối Cloud Database.', 'https://example.com/slides/week-03'),
    ('CLOUD-301', 4, 'Tuần 4: Đóng gói ứng dụng với Multi-stage Docker', 'Tối ưu image với Alpine, non-root user, .dockerignore và Docker Compose.', 'https://example.com/slides/week-04'),
    ('CLOUD-301', 5, 'Tuần 5: Triển khai Compute Serverless & Object Storage', 'Triển khai container lên Cloud Run/ECS và lưu file bài nộp lên GCS/S3.', 'https://example.com/slides/week-05'),
    ('CLOUD-301', 6, 'Tuần 6: Bảo mật Cloud, Secret Manager & HTTPS', 'Nguyên tắc Least Privilege IAM, Firewall/Security Group và tên miền HTTPS.', 'https://example.com/slides/week-06'),
    ('CLOUD-301', 7, 'Tuần 7: Observability — Structured Logging & Monitoring', 'Xuất log JSON, theo dõi CPU/RAM/HTTP Error và thiết lập Budget Alert.', 'https://example.com/slides/week-07'),
    ('CLOUD-301', 8, 'Tuần 8: CI/CD tự động & Infrastructure as Code (Terraform)', 'Pipeline GitHub Actions và khai báo hạ tầng tái lập bằng Terraform.', 'https://example.com/slides/week-08'),
    ('CLOUD-301', 9, 'Tuần 9: Backup/Restore DB & Kiểm thử tải (Load Testing)', 'Kiểm chứng sao lưu khôi phục dữ liệu và đo độ trễ P95 với k6.', 'https://example.com/slides/week-09'),
    ('CLOUD-301', 10, 'Tuần 10: Bảo vệ đồ án & Dọn sạch tài nguyên Cloud', 'Tổng duyệt 11 tiêu chí, demo hệ thống trực tiếp và terraform destroy.', 'https://example.com/slides/week-10'),

    -- WEB-302: Lập trình Web nâng cao
    ('WEB-302', 1, 'Tuần 1: Kiến trúc Web hiện đại & Giao thức HTTP/2', 'Phân tích CSR, SSR, SSG và tối ưu luồng tải tài nguyên trên trình duyệt.', 'https://example.com/slides/web-01'),
    ('WEB-302', 2, 'Tuần 2: Component Design & Type Safety trong React', 'Thiết kế component tái sử dụng, composition pattern và kiểm tra kiểu dữ liệu.', 'https://example.com/slides/web-02'),
    ('WEB-302', 3, 'Tuần 3: Hooks nâng cao & Quản lý State phức tạp', 'Xử lý bất đồng bộ, Context, reducer và đồng bộ trạng thái giữa nhiều màn hình.', 'https://example.com/slides/web-03'),
    ('WEB-302', 4, 'Tuần 4: Điều hướng SPA, Form Validation & Truy cập (A11y)', 'Xây dựng routing phía client, validate biểu mẫu và tuân thủ chuẩn WCAG cơ bản.', 'https://example.com/slides/web-04'),
    ('WEB-302', 5, 'Tuần 5: CSS Architecture, Design Tokens & Responsive UX', 'Hệ thống biến thiết kế, Grid/Flexbox linh hoạt và hỗ trợ đa thiết bị.', 'https://example.com/slides/web-05'),
    ('WEB-302', 6, 'Tuần 6: Thiết kế API REST/GraphQL & Caching phía Client', 'Chuẩn hóa phản hồi API, chiến lược stale-while-revalidate và hủy yêu cầu thừa.', 'https://example.com/slides/web-06'),
    ('WEB-302', 7, 'Tuần 7: Tối ưu hiệu năng Web & Core Web Vitals', 'Code splitting, lazy loading, tối ưu LCP/CLS/INP và phân tích bundle.', 'https://example.com/slides/web-07'),
    ('WEB-302', 8, 'Tuần 8: Kiểm thử Frontend — Unit, Integration & E2E', 'Viết test cho component, luồng biểu mẫu và kiểm thử đầu cuối tự động.', 'https://example.com/slides/web-08'),
    ('WEB-302', 9, 'Tuần 9: Bảo mật phía Client — XSS, CSRF & CSP', 'Chống chèn mã độc, cấu hình Content Security Policy và quản lý phiên an toàn.', 'https://example.com/slides/web-09'),
    ('WEB-302', 10, 'Tuần 10: Triển khai ứng dụng Web & Đánh giá đồ án', 'Cấu hình CDN, nén tài nguyên, theo dõi lỗi thực tế và trình bày sản phẩm.', 'https://example.com/slides/web-10'),

    -- SEC-303: An toàn & Bảo mật thông tin
    ('SEC-303', 1, 'Tuần 1: Nguyên lý CIA, Mô hình mối đe dọa & Quản trị rủi ro', 'Nhận diện tài sản thông tin, bề mặt tấn công và lập mô hình threat modeling.', 'https://example.com/slides/sec-01'),
    ('SEC-303', 2, 'Tuần 2: Mật mã học ứng dụng — Đối xứng, Bất đối xứng & Hash', 'Ứng dụng AES-GCM, RSA/ECC, SHA-256 và băm mật khẩu với bcrypt/Argon2.', 'https://example.com/slides/sec-02'),
    ('SEC-303', 3, 'Tuần 3: Xác thực, Quản lý phiên & OAuth 2.0 / OIDC', 'Thiết kế luồng đăng nhập an toàn, JWT, refresh token và xác thực đa yếu tố.', 'https://example.com/slides/sec-03'),
    ('SEC-303', 4, 'Tuần 4: Kiểm soát truy cập — RBAC, ABAC & Least Privilege', 'Phòng chống leo thang đặc quyền và kiểm tra quyền sở hữu tài nguyên.', 'https://example.com/slides/sec-04'),
    ('SEC-303', 5, 'Tuần 5: Bảo mật ứng dụng Web — OWASP Top 10 (Phần 1)', 'Phân tích và khắc phục SQL Injection, Broken Access Control và Injection.', 'https://example.com/slides/sec-05'),
    ('SEC-303', 6, 'Tuần 6: Bảo mật ứng dụng Web — OWASP Top 10 (Phần 2)', 'Khắc phục XSS, CSRF, SSRF, lỗi cấu hình bảo mật và upload tệp không an toàn.', 'https://example.com/slides/sec-06'),
    ('SEC-303', 7, 'Tuần 7: Bảo mật mạng, TLS 1.3 & Tường lửa ứng dụng', 'Cơ chế bắt tay TLS, chứng chỉ số, Reverse Proxy và giới hạn lưu lượng.', 'https://example.com/slides/sec-07'),
    ('SEC-303', 8, 'Tuần 8: Bảo mật Container, Phụ thuộc & Chuỗi cung ứng', 'Quét lỗ hổng image, kiểm tra CVE thư viện và quản lý khóa bí mật an toàn.', 'https://example.com/slides/sec-08'),
    ('SEC-303', 9, 'Tuần 9: Giám sát an ninh, Nhật ký kiểm toán & Ứng phó sự cố', 'Thiết lập audit log, phát hiện hành vi bất thường và quy trình xử lý sự cố.', 'https://example.com/slides/sec-09'),
    ('SEC-303', 10, 'Tuần 10: Đánh giá bảo mật & Tổng kết đồ án', 'Thực hiện rà soát bảo mật hộp đen/trắng và viết báo cáo khắc phục.', 'https://example.com/slides/sec-10'),

    -- ML-304: Học máy & Khoa học dữ liệu
    ('ML-304', 1, 'Tuần 1: Tổng quan Khoa học dữ liệu & Quy trình Học máy', 'Hiểu vòng đời bài toán ML, phân loại học có giám sát và không giám sát.', 'https://example.com/slides/ml-01'),
    ('ML-304', 2, 'Tuần 2: Khám phá dữ liệu (EDA) & Trực quan hóa', 'Phân tích phân phối, ngoại lai, tương quan và trực quan hóa dữ liệu đa chiều.', 'https://example.com/slides/ml-02'),
    ('ML-304', 3, 'Tuần 3: Tiền xử lý dữ liệu & Kỹ thuật tạo đặc trưng', 'Xử lý giá trị thiếu, mã hóa biến phân loại, chuẩn hóa và chọn lọc đặc trưng.', 'https://example.com/slides/ml-03'),
    ('ML-304', 4, 'Tuần 4: Hồi quy tuyến tính, Logistic & Regularization', 'Tối ưu hóa bằng Gradient Descent, Ridge/Lasso và đánh giá sai số dự đoán.', 'https://example.com/slides/ml-04'),
    ('ML-304', 5, 'Tuần 5: Cây quyết định, Random Forest & Gradient Boosting', 'Hiểu cơ chế phân tách nút, giảm phương sai với Bagging và tối ưu Boosting.', 'https://example.com/slides/ml-05'),
    ('ML-304', 6, 'Tuần 6: Đánh giá mô hình & Xử lý dữ liệu mất cân bằng', 'Cross-validation, Precision/Recall/F1, ROC-AUC và kỹ thuật cân bằng lớp.', 'https://example.com/slides/ml-06'),
    ('ML-304', 7, 'Tuần 7: Học không giám sát — Phân cụm & Giảm chiều dữ liệu', 'Áp dụng K-Means, DBSCAN và PCA để khám phá cấu trúc tiềm ẩn trong dữ liệu.', 'https://example.com/slides/ml-07'),
    ('ML-304', 8, 'Tuần 8: Nhập môn Mạng nơ-ron & Học sâu', 'Kiến trúc Perceptron, lan truyền ngược, hàm kích hoạt và kỹ thuật Dropout.', 'https://example.com/slides/ml-08'),
    ('ML-304', 9, 'Tuần 9: Đóng gói mô hình & Triển khai API dự đoán (MLOps)', 'Xuất pipeline huấn luyện, phục vụ mô hình qua REST API và theo dõi độ lệch.', 'https://example.com/slides/ml-09'),
    ('ML-304', 10, 'Tuần 10: Đạo đức AI, Giải thích mô hình & Báo cáo đồ án', 'Đánh giá thiên lệch dữ liệu, giải thích đặc trưng quan trọng và trình bày kết quả.', 'https://example.com/slides/ml-10')
) AS v(course_code, week_number, title, description, slide_url)
JOIN courses c ON c.code = v.course_code
ON CONFLICT (course_id, week_number) DO NOTHING;

-- Chỉ thêm bài mẫu còn thiếu; giữ nguyên bài tập và hạn nộp đã tồn tại.
INSERT INTO assignments (week_id, title, description, due_date, status)
SELECT sw.id, v.title, v.description, v.due_date, v.status
FROM (
  VALUES
    -- CLOUD-301 (giữ nguyên chính xác 6 bài tập gốc để tương thích seed-demo.cjs)
    ('CLOUD-301', 1, 'Lab 01 — Khởi tạo Git Repo & Chống Conflict', 'Thiết lập nhánh, .gitignore, .env.example và xác nhận vai trò TV1–TV5.', NOW() + INTERVAL '7 days', 'OPEN'),
    ('CLOUD-301', 2, 'Lab 02 — Xây dựng API Auth & Syllabus', 'Hoàn thiện endpoint /health, /api/v1/auth/* và CRUD Syllabus.', NOW() + INTERVAL '14 days', 'OPEN'),
    ('CLOUD-301', 4, 'Lab 03 — Đóng gói Docker Multi-stage v1.0', 'Build image chạy độc lập trên tối thiểu 2 máy khác nhau.', NOW() + INTERVAL '28 days', 'OPEN'),
    ('CLOUD-301', 5, 'Lab 04 — Triển khai MVP lên Cloud Run / ECS', 'Cung cấp URL HTTPS công khai và kiểm thử kết nối với Managed DB.', NOW() + INTERVAL '35 days', 'OPEN'),
    ('CLOUD-301', 7, 'Lab 05 — Thiết lập Logging, Monitoring & CI/CD', 'Chụp minh chứng Dashboard 4 chỉ số và chạy thành công GitHub Actions.', NOW() + INTERVAL '49 days', 'OPEN'),
    ('CLOUD-301', 9, 'Lab 06 — Kiểm thử tải k6 & Backup/Restore DB', 'Thực hiện test T1–T7 và báo cáo phân vị P95 dưới 100 VU.', NOW() + INTERVAL '63 days', 'OPEN'),

    -- WEB-302: Lập trình Web nâng cao
    ('WEB-302', 2, 'Web Lab 01 — Thiết kế thư viện UI Component', 'Xây dựng bộ component nút bấm, bảng dữ liệu, hộp thoại và tài liệu sử dụng.', NOW() + INTERVAL '10 days', 'OPEN'),
    ('WEB-302', 4, 'Web Lab 02 — Biểu mẫu đa bước & Kiểm tra truy cập', 'Hoàn thiện form validate phía client kèm hỗ trợ bàn phím và nhãn ARIA.', NOW() + INTERVAL '21 days', 'OPEN'),
    ('WEB-302', 7, 'Web Lab 03 — Tối ưu hiệu năng & Core Web Vitals', 'Đo trước/sau tối ưu bundle, lazy loading và báo cáo điểm Lighthouse.', NOW() + INTERVAL '38 days', 'OPEN'),
    ('WEB-302', 9, 'Web Lab 04 — Kiểm thử E2E & Cấu hình CSP', 'Viết kịch bản kiểm thử luồng chính và cấu hình bảo mật header phía client.', NOW() + INTERVAL '52 days', 'OPEN'),

    -- SEC-303: An toàn & Bảo mật thông tin
    ('SEC-303', 2, 'Sec Lab 01 — Mã hóa tệp & Băm mật khẩu an toàn', 'Hiện thực hóa mã hóa AES-GCM và so sánh tốc độ băm SHA-256 với bcrypt.', NOW() + INTERVAL '12 days', 'OPEN'),
    ('SEC-303', 5, 'Sec Lab 02 — Kiểm thử & Vá lỗ hổng SQL Injection', 'Phát hiện điểm yếu trong API mẫu và chuyển sang truy vấn tham số hóa.', NOW() + INTERVAL '26 days', 'OPEN'),
    ('SEC-303', 7, 'Sec Lab 03 — Phân quyền RBAC & Thiết lập HTTPS', 'Kiểm tra ma trận phân quyền người dùng và xác minh cấu hình TLS 1.3.', NOW() + INTERVAL '42 days', 'OPEN'),
    ('SEC-303', 10, 'Sec Lab 04 — Báo cáo đánh giá an toàn hệ thống', 'Lập báo cáo threat model, danh sách lỗ hổng ưu tiên và phương án khắc phục.', NOW() + INTERVAL '60 days', 'OPEN'),

    -- ML-304: Học máy & Khoa học dữ liệu
    ('ML-304', 2, 'ML Lab 01 — Khám phá & Trực quan hóa tập dữ liệu', 'Thực hiện EDA, phát hiện ngoại lai và rút ra 5 nhận xét có ý nghĩa từ dữ liệu.', NOW() + INTERVAL '11 days', 'OPEN'),
    ('ML-304', 4, 'ML Lab 02 — Mô hình Hồi quy & Tối ưu Regularization', 'So sánh Linear Regression, Ridge và Lasso trên tập kiểm định chéo.', NOW() + INTERVAL '24 days', 'OPEN'),
    ('ML-304', 6, 'ML Lab 03 — Phân loại & Đánh giá với ROC-AUC / F1', 'Huấn luyện Random Forest, Gradient Boosting và xử lý mất cân bằng lớp.', NOW() + INTERVAL '40 days', 'OPEN'),
    ('ML-304', 9, 'ML Lab 04 — Triển khai API dự đoán & Giám sát mô hình', 'Đóng gói pipeline dự đoán thành dịch vụ REST và ghi nhận chỉ số độ trễ.', NOW() + INTERVAL '56 days', 'OPEN')
) AS v(course_code, week_num, title, description, due_date, status)
JOIN courses c ON c.code = v.course_code
JOIN syllabus_weeks sw ON sw.course_id = c.id AND sw.week_number = v.week_num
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
--   Cùng 2 bản ghi mẫu trong bảng `submissions` (2 Đã nộp, 4 Chưa nộp của CLOUD-301)
--   để giảng viên mở URL là kiểm thử được ngay bộ lọc Chưa nộp / Đã nộp.
-- ==============================================================================
