# Checklist Kiểm duyệt & Theo dõi Sản phẩm Nộp (Owned by TV5 & TV1)

> Rà soát toàn bộ 11 tiêu chí bắt buộc trước hạn nộp.
> Cập nhật thực tế sau khi merge TV1–TV4, hoàn thiện Backend TV2 và triển khai GCP (`coursehub-cloud-202612`) ngày **20/12/2026**.

---

## 1. Checklist 11 tiêu chí bắt buộc trước khi nộp (Mục 12 Đề bài)

| STT | Hạng mục kiểm duyệt bắt buộc | Trạng thái | Người xác nhận / Minh chứng |
| :-: | :--- | :-: | :--- |
| 1 | URL công khai truy cập được bình thường từ mạng ngoài (HTTPS). | `[x] Đạt` | `https://coursehub-cloud-gysvbddtla-as.a.run.app` (`HTTP/2 200`, SSL Google managed) |
| 2 | Tài khoản demo (Giảng viên & Sinh viên) và dữ liệu mẫu hoạt động đúng. | `[x] Đạt` | `instructor@coursehub.demo`, `student@coursehub.demo` (10 tuần, 6 bài tập, 2 bài đã nộp / 4 chưa nộp; mật khẩu lưu ở Secret Manager `coursehub-cloud-seed-password`) |
| 3 | Repository Git không chứa mật khẩu, access key, private key hay file `.env`. | `[x] Đạt` | `check_tracked_files.py` PASS; `.gitignore` & `.dockerignore` chặn toàn bộ secret/tfvars/tfstate |
| 4 | Docker image build và chạy thành công độc lập trên máy khác. | `[x] Đạt` | `coursehub-cloud:v1.0` & `coursehub-db-tools:v1.0` (đã thêm `package-lock.json`, pass `npm ci` Docker build & `verify-stack.sh`) |
| 5 | Database lưu dữ liệu bền vững và file nộp bài còn nguyên sau khi restart (T4). | `[x] Đạt` | Revision `coursehub-cloud-00002-m9d` giữ nguyên `10/6/2/4`; upload PDF thật lên GCS PASS |
| 6 | Endpoint `/health` trả về mã HTTP 200 và trạng thái hợp lệ. | `[x] Đạt` | `GET /health` → `HTTP/2 200` (`database: "connected"`), và `503` khi DB mất kết nối |
| 7 | Có log ứng dụng tập trung và tối thiểu 1 thông tin giám sát (CPU/RAM/Request). | `[x] Đạt` | Cloud Logging JSON (`severity`, `method`, `path`, `status`, `latency_ms`) + Dashboard 5 chỉ số + Uptime Check 60s + 5xx Alert |
| 8 | Sơ đồ kiến trúc (`docs/architecture.png`) trong báo cáo & README khớp thực tế. | `[x] Đạt` | Có tại `docs/architecture.png` (lưu ý minor: tên secret thực tế có tiền tố `coursehub-cloud-*` và path trong container là `/app/public`, có thêm bucket backup riêng) |
| 9 | `README.md` đủ 9 mục để một thành viên khác triển khai lại từ đầu được. | `[x] Đạt` | Đã cập nhật đủ 9 mục với URL live, lệnh Docker, Terraform, Secret Manager, kiểm thử & dọn tài nguyên |
| 10 | Báo cáo PDF 10–20 trang có đủ bảng kiểm thử T1–T7, minh chứng và dự toán chi phí. | `[x] Đạt` | `docs/BaoCao_CourseHub_Cloud.pdf` (19 trang, Times New Roman `.docx` + ảnh live UI + biểu đồ thật) |
| 11 | Đã chuẩn bị sẵn kịch bản/lệnh dọn sạch toàn bộ tài nguyên tính phí sau khi chấm. | `[x] Đạt` | `./terraform/scripts/cost-control.sh destroy-all coursehub-cloud-202612` (đã thêm kiểm tra khớp `project_id` và kiểm kê đủ 7 nhóm tài nguyên) |

---

## 2. Danh mục 6 sản phẩm nộp cuối kỳ (Mục 7 Đề bài)
- [x] **1. Link Repository Git công khai** (`https://github.com/luongjuan123/COURSEHUB`, đã gắn tag `v1.0.1`, sạch secret & `.env`)
- [x] **2. Link ứng dụng đang hoạt động trên Internet** (`https://coursehub-cloud-gysvbddtla-as.a.run.app`, HTTPS, có sẵn 2 tài khoản demo + 10 tuần mẫu)
- [x] **3. Báo cáo PDF (10–20 trang)** — `docs/BaoCao_CourseHub_Cloud.pdf` & `.docx` (19 trang, Times New Roman only, kèm ảnh live UI & 2 biểu đồ thực đo)
- [x] **4. Slide thuyết trình (14 slide)** — `docs/Slide_CourseHub_Cloud.pdf` & `.html` (chia đều 5 thành viên TV1–TV5)
- [ ] **5. Video demo (5–7 phút)** — Đã chuẩn bị sẵn kịch bản 6:15 tại `docs/video-demo-script.md` (nhóm tự quay màn hình & lồng tiếng)
- [ ] **6. Bảng phân công & tỷ lệ đóng góp** — Nhóm điền họ tên/MSSV thực tế và ký xác nhận trong `docs/team-roles.md`

---

## 3. Theo dõi 5 hạng mục điểm cộng (+1,75 điểm)
- [x] Pipeline CI/CD tự động bằng GitHub Actions (`.github/workflows/ci-cd.yml` & `deploy-gcp.yml`) — **+0,5đ** *(cần cấu hình WIF & vars trên GitHub Repo nếu chạy CD trực tiếp)*
- [x] Infrastructure as Code bằng Terraform (`terraform/`) — **+0,5đ** *(đã validate & `terraform apply` thành công toàn bộ trên `coursehub-cloud-202612`)*
- [~] HTTPS và Tên miền tùy chỉnh — **+0,25đ** *(đã có HTTPS Google-managed mặc định `*.a.run.app`; gắn custom domain khi nhóm có tên miền xác minh)*
- [x] Sao lưu và khôi phục Database được kiểm chứng — **+0,25đ** *(Cloud SQL backup `1797732976379` + GCS dump `verify-20261220T021450Z.dump` restore khớp 100% SHA-256 cả 4 bảng)*
- [x] Kiểm thử tải k6 và phân tích kết quả (`tests/load/k6-deadline-rush.js`) — **+0,25đ** *(20,193 req, P95 `97.45 ms`, lỗi `0.00%`)*
