# Backend — CourseHub Cloud API

## Quyền sở hữu thư mục (Chống Conflict)
- **`src/`, `tests/`, `package.json`, `package-lock.json`**: **TV2** (Backend & Security)
- **`db/` (`init.sql`, `seed.sql`)**: **TV4** (Database, Docker & CI/CD)

> TV2 và TV4 không sửa file thuộc phần của nhau; mọi thay đổi API hoặc DB schema cần thống nhất trước tại `../docs/api-contract.md`.

## Chạy cục bộ (Local)
```bash
# 1. Đảm bảo đã copy .env ở thư mục gốc và bật PostgreSQL (docker compose up db -d)
cd backend
npm install
npm run dev
```

Kiểm tra health endpoint:
```bash
curl http://localhost:8080/health
```
