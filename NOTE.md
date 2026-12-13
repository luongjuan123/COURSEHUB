# 📘 NOTE.md — Sổ tay Phối hợp Nhóm 5 Người & Chống Conflict GitHub khi Dùng AI Agent

> **ĐỌC KỸ TRƯỚC KHI CODE!**
> Cả 5 thành viên đều dùng AI Coding Agent (Antigravity, Cursor, Claude Code, GitHub Copilot, Windsurf...). Nếu không có kỷ luật phân vùng thư mục và quy trình Git thống nhất, AI sẽ tự ý sửa chéo file, format lại code, hoặc đổi API khiến cả nhóm bị **merge conflict liên tục**, thậm chí **lộ secret (0 điểm bảo mật)**.

---

## Phần 1 — Bắt đầu nhanh trong 5 phút

1. **Clone repo & cấu hình Git chống lệch dòng (Windows/macOS/Linux):**
   ```bash
   git clone <LINK_REPO_CUA_NHOM>
   cd COURSEHUB
   git config core.autocrlf input
   git config pull.rebase true
   ```
2. **Tạo file môi trường cục bộ (KHÔNG commit `.env`):**
   ```bash
   cp .env.example .env
   ```
3. **Xác nhận vai trò của bạn (TV1 – TV5)** trong bảng [Phần 2](#phần-2--bản-đồ-sở-hữu-thư-mục--file-file-ownership-matrix) và điền thông tin vào [docs/team-roles.md](docs/team-roles.md) ngay trong Tuần 1.
4. **Đọc hợp đồng API khóa cứng** tại [docs/api-contract.md](docs/api-contract.md) — đây là nguồn chân lý duy nhất giữa Frontend, Backend, Database và QA.
5. **Chạy thử stack cục bộ bằng Docker (từ Tuần 2 trở đi):**
   ```bash
   docker compose up --build
   ```

---

## Phần 2 — Bản đồ Sở hữu Thư mục & File (File Ownership Matrix)

Nguyên tắc tối thượng: **Mỗi thư mục chỉ có 1 người (1 thành viên) có quyền sửa chính.** Nếu cần sửa ngoài phạm vi của mình, **nhắn chủ sở hữu** tạo PR nhỏ hoặc xin duyệt trực tiếp trên PR.

| Thành viên | Vai trò chuyên trách | Thư mục / File ĐỘC QUYỀN sở hữu | KHÔNG được tự ý sửa |
| :--- | :--- | :--- | :--- |
| **TV1** | Nhóm trưởng & Cloud/DevOps | `terraform/**`, `docs/architecture.png`, Cloud Console, IAM, Budget Alert, Monitoring | `backend/src/**`, `frontend/**`, `backend/db/**` |
| **TV2** | Backend & Security | `backend/src/**`, `backend/package.json`, `backend/package-lock.json`, `backend/tests/**` | `frontend/**`, `backend/db/**`, `terraform/**`, `Dockerfile` |
| **TV3** | Frontend & UX | `frontend/**` | `backend/**`, `terraform/**`, `Dockerfile`, `.github/**` |
| **TV4** | Database, Docker & CI/CD | `backend/db/**`, `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `.env.example`, `.github/workflows/**` | `backend/src/**`, `frontend/**`, `terraform/**` |
| **TV5** | QA, Load Test & Docs | `tests/**`, `docs/test-results.md`, `docs/checklist.md`, `docs/team-roles.md`, `README.md` | `backend/src/**`, `frontend/**`, `terraform/**` |

> **Lưu ý ranh giới quan trọng trong `backend/`:**
> - **TV2** chỉ làm việc trong `backend/src/`, `backend/tests/`, `backend/package*.json`.
> - **TV4** chỉ làm việc trong `backend/db/` (`init.sql`, `seed.sql`).
> - Nhờ tách rạch ròi như vậy, TV2 viết API và TV4 viết SQL/Seed chạy song song **không bao giờ đụng file nhau**.

### Các file dùng chung (Shared Files)
Các file sau ảnh hưởng toàn nhóm, **cấm sửa kèm trong PR tính năng**:
- `docs/api-contract.md` (Hợp đồng API & Schema DB)
- `.gitignore`, `.editorconfig`, `.gitattributes`
- `NOTE.md`, `AGENTS.md`
- `.github/CODEOWNERS`, `.github/pull_request_template.md`

---

## Phần 3 — Quy trình Git chuẩn cho 5 người (Chống Conflict)

### 3.1. Cài đặt Branch Protection trên GitHub (TV1 làm ngay Tuần 1)
Vào **GitHub Repo → Settings → Branches → Add branch protection rule** cho nhánh `main`:
- [x] **Require a pull request before merging** (Require approvals: `1`).
- [x] **Dismiss stale pull request approvals when new commits are pushed**.
- [x] **Require status checks to pass before merging** (chọn job CI `verify` & `docker-build` khi CI chạy).
- [x] **Do not allow bypassing the above settings** (hoặc ít nhất chặn `force push` và `delete branch`).
- **Tuyệt đối cấm push trực tiếp lên `main`!**

### 3.2. Quy ước đặt tên nhánh & Commit
- **Tên nhánh:** `tv<1-5>/<loai>/<mo-ta-ngan>` (chữ thường, gạch ngang):
  - `tv1/infra/terraform-cloudrun`
  - `tv2/feat/auth-jwt`
  - `tv3/ui/syllabus-table`
  - `tv4/db/init-seed-sql`
  - `tv5/qa/k6-deadline-rush`
  - Các `<loai>` chuẩn: `feat`, `fix`, `ui`, `db`, `infra`, `ci`, `qa`, `docs`, `chore`.
- **Tên Commit (Conventional Commits):**
  - `feat(be): add JWT login and register endpoints`
  - `ui(fe): implement 10-week syllabus table`
  - `db(sql): add idempotent seed data for 10 weeks`
  - `infra(tf): add Cloud Run and PostgreSQL module`
  - `qa(k6): add deadline-rush load test script`

### 3.3. Quy trình 6 bước hằng ngày
```bash
# Bước 1: Luôn cập nhật main mới nhất trước khi bắt đầu việc mới
git checkout main
git pull --rebase origin main

# Bước 2: Tạo nhánh mới đúng tên vai trò
git checkout -b tv2/feat/auth-jwt

# Bước 3: Code / dùng AI Agent làm ĐÚNG 1 việc nhỏ

# Bước 4: Kiểm tra phạm vi trước khi add/commit (CỰC KỲ QUAN TRỌNG)
git status
git diff --stat

# Bước 5: Đồng bộ với main mới nhất trước khi đẩy lên GitHub
git fetch origin
git rebase origin/main

# Bước 6: Push nhánh và mở Pull Request trên GitHub
git push -u origin tv2/feat/auth-jwt
```
> **Quy tắc nhịp độ:** Không ngâm nhánh quá **2–3 ngày**. PR càng nhỏ (100–300 dòng, 1 tính năng gọn), review càng nhanh và **tỷ lệ conflict gần bằng 0%**.

---

## Phần 4 — CẢNH BÁO & QUY TẮC VÀNG KHI CẢ 5 NGƯỜI DÙNG AI AGENT

Khi cả 5 người dùng AI Agent trên cùng 1 repo, conflict thường **không phải do bạn viết code trùng**, mà do AI tự động làm những việc ngoài yêu cầu.

### 4.1. 8 bẫy conflict & rủi ro phổ biến nhất do AI Agent gây ra
1. **AI "tốt bụng" sửa lấn sang thư mục người khác:** Bạn nhờ TV3 sửa form nộp bài trên Frontend, AI tự tiện sửa luôn route API trong `backend/src/` hoặc sửa `docker-compose.yml` để "tiện test".
2. **AI tự format lại toàn bộ file:** Đổi nháy đơn/nháy kép, thêm/bớt dấu chấm phẩy, sắp xếp lại import ở những dòng bạn không đụng tới → tạo diff giả hàng trăm dòng gây conflict với người sửa sau.
3. **AI tự bịa/đổi tên field JSON hoặc endpoint:** AI đổi `due_date` thành `deadline`, hoặc đổi `/api/v1/submissions` thành `/api/submissions` khác với `docs/api-contract.md`.
4. **AI tự ý chạy `npm install <gói-lạ>`:** Làm thay đổi `package.json` và `package-lock.json` hàng nghìn dòng mà các thành viên khác không biết.
5. **AI chạy lệnh Git nguy hiểm:** Tự động chạy `git commit`, `git push --force`, `git reset --hard`, hoặc merge thẳng vào `main`.
6. **AI làm lộ secret (RỦI RO 0 ĐIỂM THEO MỤC 8 ĐỀ BÀI):** Hardcode password DB/JWT trong code, tạo file `.env` sai tên khiến `.gitignore` bỏ sót, hoặc commit file key JSON của GCP/AWS.
7. **AI để lại rác cấu hình IDE/Agent:** Đẩy thư mục `.cursor/`, `.claude/`, `.gemini/`, `scratch/`, hoặc file nháp vào commit.
8. **Hai AI tạo file/hàm trùng nhau:** Cả 2 người không `git pull` trước khi mở phiên AI mới, dẫn đến viết đè cùng một tính năng.

### 4.2. 6 Quy tắc BẮT BUỘC khi làm việc với AI Agent
1. **Đầu mọi phiên AI, bắt buộc yêu cầu AI đọc `AGENTS.md` và `docs/api-contract.md`** trước khi viết bất kỳ dòng code nào.
2. **Khóa chặt phạm vi thư mục ngay trong prompt** (dùng mẫu prompt ở mục 4.3 bên dưới).
3. **KHÔNG cho AI tự chạy `git commit` và `git push`.** Con người luôn là người chạy lệnh Git sau khi tự kiểm tra diff.
4. **Mỗi phiên AI = 1 task nhỏ = 1 nhánh Git.** Làm xong task đó thì commit, mở PR, rồi mới mở task mới.
5. **Chạy "Checklist 30 giây" trước mỗi lần `git commit`:**
   ```bash
   git status                     # Không có file .env, *.key, *.json lạ, .cursor/, .claude/
   git diff --stat                # 100% file liệt kê phải nằm trong quyền sở hữu của bạn
   git diff                       # Kiểm tra nhanh không có password/token thật và không reformat bừa
   ```
6. **Không nhờ AI "refactor toàn bộ repo" hoặc "tự sửa lỗi ở file của thành viên khác".** Nếu lỗi nằm ở phần của người khác, hãy gửi log lỗi qua nhóm chat để chủ sở hữu tự sửa.

### 4.3. Mẫu Prompt khóa phạm vi (Copy-Paste cho từng thành viên)

#### Mẫu cho TV1 (Cloud/DevOps & Terraform):
```text
Hãy đọc `AGENTS.md` và `NOTE.md` trước.
Tôi là TV1 (Cloud/DevOps Lead). Phạm vi được phép sửa của tôi CHỈ là: `terraform/**` và `docs/architecture.png`.
TUYỆT ĐỐI KHÔNG sửa file trong `backend/`, `frontend/`, `tests/`, `.github/`, hay `README.md`.
TUYỆT ĐỐI KHÔNG chạy `git commit`, `git push`, và không ghi giá trị secret/credentials thật vào file.
Nhiệm vụ lần này: [mô tả cụ thể 1 task hạ tầng/Terraform].
```

#### Mẫu cho TV2 (Backend & Security):
```text
Hãy đọc `AGENTS.md` và `docs/api-contract.md` trước.
Tôi là TV2 (Backend & Security). Phạm vi được phép sửa của tôi CHỈ là: `backend/src/**`, `backend/tests/**`, `backend/package.json`.
TUYỆT ĐỐI KHÔNG sửa `backend/db/**` (của TV4), `frontend/**` (của TV3), `Dockerfile`, `docker-compose.yml`, hay `terraform/**`.
Mọi endpoint, status code và JSON field phải khớp 100% với `docs/api-contract.md`. Không cài thêm package nếu tôi chưa đồng ý. Không chạy `git commit`/`git push`.
Nhiệm vụ lần này: [mô tả cụ thể 1 route/middleware].
```

#### Mẫu cho TV3 (Frontend & UX):
```text
Hãy đọc `AGENTS.md` và `docs/api-contract.md` trước.
Tôi là TV3 (Frontend & UX). Phạm vi được phép sửa của tôi CHỈ là: `frontend/**`.
TUYỆT ĐỐI KHÔNG sửa `backend/**`, `Dockerfile`, `docker-compose.yml`, hay `terraform/**`.
Gọi đúng endpoint và tên field JSON trong `docs/api-contract.md`. Nếu thấy thiếu API, hãy báo cho tôi thay vì tự sửa Backend. Không tự cài thêm package khi chưa hỏi. Không chạy `git commit`/`git push`.
Nhiệm vụ lần này: [mô tả cụ thể 1 màn hình/component].
```

#### Mẫu cho TV4 (Database, Docker & CI/CD):
```text
Hãy đọc `AGENTS.md` và `docs/api-contract.md` trước.
Tôi là TV4 (Database, Docker & CI/CD). Phạm vi được phép sửa của tôi CHỈ là: `backend/db/**`, `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `.env.example`, `.github/workflows/**`.
TUYỆT ĐỐI KHÔNG sửa `backend/src/**` (của TV2), `frontend/**` (của TV3), hay `terraform/**` (của TV1).
Không ghi mật khẩu thật vào `.env.example` hay SQL/workflow. Không chạy `git commit`/`git push`.
Nhiệm vụ lần này: [mô tả cụ thể 1 task DB/Docker/CI].
```

#### Mẫu cho TV5 (QA, Load Test & Docs):
```text
Hãy đọc `AGENTS.md` và `docs/api-contract.md` trước.
Tôi là TV5 (QA, Load Test & Docs). Phạm vi được phép sửa của tôi CHỈ là: `tests/**`, `docs/test-results.md`, `docs/checklist.md`, `docs/team-roles.md`, `README.md`.
TUYỆT ĐỐI KHÔNG sửa mã nguồn trong `backend/src/**`, `frontend/**`, `terraform/**`, `Dockerfile`.
Nếu phát hiện bug ứng dụng, hãy ghi nhận báo lỗi để TV2/TV3 sửa, không tự sửa code app. Không chạy `git commit`/`git push`.
Nhiệm vụ lần này: [mô tả cụ thể 1 kịch bản kiểm thử/tài liệu].
```

---

## Phần 5 — Quy trình sửa File dùng chung (`.env.example`, `docs/api-contract.md`, `docker-compose.yml`)

Khi cần thay đổi hợp đồng API, thêm biến môi trường hoặc sửa `docker-compose.yml`:
1. **Nhắn lên nhóm chat** nêu rõ lý do và nội dung cần đổi (ví dụ: *"Cần thêm field `file_name` vào response POST `/api/v1/submissions`"*).
2. Sau khi các bên liên quan (TV2, TV3, TV4, TV5) **đồng ý**, chỉ **1 người** (thường là chủ file đó hoặc TV2/TV4) tạo nhánh riêng như `tv4/chore/update-env-example` và mở **1 PR chỉ sửa đúng file dùng chung đó**.
3. Merge PR xong → nhắn nhóm chat *"Đã cập nhật `docs/api-contract.md`, mọi người pull `main` về"*.
4. Cả 4 người còn lại chạy ngay:
   ```bash
   git fetch origin
   git rebase origin/main   # (nếu đang ở nhánh feature)
   ```

---

## Phần 6 — Cẩm nang xử lý khi lỡ bị Conflict Git (Từng bước)

### Tình huống A: AI lỡ sửa nhầm file của thành viên khác (chưa commit)
Hoàn tác riêng file bị sửa nhầm, giữ nguyên phần của mình:
```bash
git status
git checkout -- duong/dan/file-bi-sua-nham
```
Nếu AI lỡ tạo file mới ngoài phạm vi:
```bash
rm duong/dan/file-moi-tao-nham
```

### Tình huống B: Bị conflict khi chạy `git rebase origin/main` (hoặc `git pull --rebase`)
1. Xem file nào đang conflict:
   ```bash
   git status
   ```
2. Mở file được báo (`both modified`), tìm các dấu mốc:
   ```text
   <<<<<<< HEAD (hoặc tên commit)
   phần code trên main
   =======
   phần code của bạn
   >>>>>>>
   ```
3. Giữ lại phần đúng (hoặc gộp cả hai), **xóa sạch 3 dòng dấu mốc `<<<<<<<`, `=======`, `>>>>>>>`**.
4. Đánh dấu đã sửa xong và tiếp tục rebase:
   ```bash
   git add <ten-file-da-sua>
   git rebase --continue
   ```
5. Nếu rối quá muốn quay lại trạng thái an toàn trước khi rebase:
   ```bash
   git rebase --abort
   ```
   Sau đó nhắn TV1 hoặc chủ file đó cùng xem trên cuộc gọi/nhắn tin.

### Tình huống C: Conflict file `package-lock.json`
Không bao giờ sửa tay `package-lock.json`! Làm theo 3 lệnh sau:
```bash
git checkout --ours package-lock.json   # hoặc --theirs tùy hướng merge/rebase để lấy bản trên main
npm install                             # npm tự tái tạo lại lockfile chuẩn
git add package-lock.json
```

---

## Phần 7 — Quy tắc Bảo mật & Chi phí Cloud bắt buộc (Tránh mất điểm)

- **KHÔNG BAO GIỜ** đưa `.env`, mật khẩu thật, `DATABASE_URL` chứa password thật, `JWT_SECRET` thật, AWS Access Key, hay file JSON Service Account lên Git hoặc chụp màn hình đưa vào Báo cáo PDF.
- **Tài khoản Root Cloud (GCP/AWS)** bắt buộc bật **MFA** ngay từ Tuần 1; hằng ngày dùng tài khoản **IAM / Service Account phân quyền tối thiểu** (Least Privilege).
- **Bật Budget Alert** (cảnh báo 50%, 80%, 100% ngân sách, ví dụ 10 USD/tháng) và chụp ảnh minh chứng đưa vào báo cáo.
- **Dọn sạch tài nguyên** (`terraform destroy` hoặc tắt/xóa Compute, Managed DB, IP tĩnh, Disk) ngay sau khi chấm để không phát sinh chi phí ngoài ý muốn.
