# Phân công Nhóm 5 Thành viên & Ma trận RACI (Owned by TV5)

## 1. Biểu mẫu Đăng ký Thành viên & Cam kết (Hoàn thiện trong Tuần 1)
- **Tên nhóm:** `[Điền tên nhóm]`
- **Lớp:** `[Điền lớp]`
- **Nền tảng Cloud đã chốt:** `[x] GCP (asia-southeast1)` | `[ ] AWS (ap-southeast-1)`
- **GCP Project:** `coursehub-cloud-202612` (`https://coursehub-cloud-gysvbddtla-as.a.run.app`)
- **Link Repository Git:** `https://github.com/luongjuan123/COURSEHUB`

| Vị trí & Vai trò | Họ và tên | MSSV | GitHub Username | Tỷ lệ dự kiến |
| :--- | :--- | :--- | :--- | :-: |
| **TV1:** Nhóm trưởng & Cloud/DevOps | | | `@` | 20% |
| **TV2:** Backend & Security | | | `@` | 20% |
| **TV3:** Frontend & UX | | | `@` | 20% |
| **TV4:** Database, Docker & CI/CD | | | `@` | 20% |
| **TV5:** QA, Load Test & Docs | | | `@` | 20% |

---

## 2. Ma trận phân công trách nhiệm (RACI)
Quy ước: **R** (Trực tiếp thực hiện), **A** (Chịu trách nhiệm nghiệm thu), **C** (Phối hợp góp ý), **I** (Nắm thông tin chung để vấn đáp).

| Hạng mục công việc | TV1 (Cloud) | TV2 (BE) | TV3 (FE) | TV4 (DB/CI) | TV5 (QA/Doc) |
| :--- | :-: | :-: | :-: | :-: | :-: |
| Thiết kế kiến trúc & Quản trị hạ tầng Cloud | **A / R** | C | I | C | I |
| Lập trình Backend, API, `/health` & Bảo mật App | C | **A / R** | C | C | I |
| Lập trình Frontend Syllabus & Nộp bài | I | C | **A / R** | I | C |
| Thiết kế Database, Seed Data & Backup/Restore | C | C | I | **A / R** | I |
| Đóng gói Docker, CI/CD & HTTPS/Domain | C | C | I | **A / R** | C |
| Terraform (IaC), Observability & Quản trị Chi phí | **A / R** | C | I | C | I |
| Kiểm thử T1–T7 & Kiểm thử tải (Load Test) | C | C | C | C | **A / R** |
| Báo cáo PDF, Slide, Video Demo & `README.md` | C | C | C | C | **A / R** |

---

## 3. Tóm tắt Lộ trình 10 tuần
- **Tuần 1:** Chốt nền tảng Cloud, bật MFA, dựng repo + branch protection, chốt `docs/api-contract.md` & SQL 4 bảng.
- **Tuần 2:** Xây Auth (JWT) + Syllabus + Frontend cơ bản + Seed data + `docker-compose.yml` chạy local.
- **Tuần 3:** Hoàn thiện CRUD Bài tập, Nộp bài (Object Storage), bộ lọc Chưa nộp / Đã nộp, validation T6.
- **Tuần 4:** Multi-stage `Dockerfile`, tag `v1.0`, build & chạy kiểm chứng độc lập trên tối thiểu 2 máy.
- **Tuần 5:** Triển khai Cloud bản MVP Live (Compute + Managed DB + Private Bucket + Secret Manager), test T1–T5.
- **Tuần 6:** Monitoring Dashboard, Structured JSON Log, CI/CD GitHub Actions (+0,5đ), HTTPS & Tên miền (+0,25đ).
- **Tuần 7:** Terraform IaC (+0,5đ), kiểm chứng Backup/Restore DB (+0,25đ), kiểm thử tải k6 (+0,25đ).
- **Tuần 8:** Chạy chính thức toàn bộ T1–T7, diễn tập triển khai lại theo `README.md`, bảng dự toán chi phí.
- **Tuần 9:** Hoàn thiện Báo cáo PDF (10–20 trang), Slide thuyết trình, Video demo (5–7 phút).
- **Tuần 10:** Tổng duyệt 11 tiêu chí, nộp 6 sản phẩm, bảo vệ vấn đáp & dọn sạch tài nguyên Cloud.

---

## 4. Bảng tổng kết đánh giá tỷ lệ đóng góp cuối kỳ (Tuần 10)

| STT | Họ và tên thành viên | Các hạng mục đã hoàn thành thực tế | Tỷ lệ đóng góp (%) | Xác nhận |
| :-: | :--- | :--- | :-: | :-: |
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |
| 4 | | | | |
| 5 | | | | |
| | **TỔNG CỘNG** | **Xác nhận thống nhất của toàn bộ nhóm** | **100%** | |
