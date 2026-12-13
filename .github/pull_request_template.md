## Vai trò người tạo PR
- [ ] TV1 — Nhóm trưởng & Cloud/DevOps
- [ ] TV2 — Backend & Security
- [ ] TV3 — Frontend & UX
- [ ] TV4 — Database, Docker & CI/CD
- [ ] TV5 — QA, Load Test & Docs

## Mô tả thay đổi
<!-- Mô tả ngắn gọn 1–3 dòng về những gì PR này làm -->


## Ảnh hưởng đến hệ thống dùng chung
- Có thay đổi API Contract (`docs/api-contract.md`)? `[ ] Không / [ ] Có (đã thống nhất nhóm)`
- Có thêm biến môi trường (`.env.example`)? `[ ] Không / [ ] Có (đã báo cả nhóm)`
- Có thay đổi Database Schema (`backend/db/init.sql`)? `[ ] Không / [ ] Có (đã báo TV2 & TV4)`

## Checklist chống Conflict & Kiểm soát AI Agent (BẮT BUỘC)
- [ ] Đã chạy `git fetch origin && git rebase origin/main` trước khi đẩy PR.
- [ ] Đã kiểm tra `git diff --stat`: **100% file sửa nằm đúng phạm vi vai trò của tôi** (không bị AI Agent sửa lấn sang thư mục người khác).
- [ ] Không chứa file `.env`, mật khẩu thật, access key, private key, hay `*.tfvars`.
- [ ] Không chứa thư mục rác của AI/IDE (`.cursor/`, `.claude/`, `.gemini/`, `node_modules/`).
- [ ] Không đổi tên field JSON / endpoint trái với `docs/api-contract.md`.
- [ ] Đã chạy kiểm tra cục bộ thành công trước khi mở PR.
