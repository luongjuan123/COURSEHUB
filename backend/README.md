# Backend — CourseHub Cloud API

REST API Node.js/Express + PostgreSQL 16 tuân thủ đầy đủ 14 endpoint trong [`../docs/api-contract.md`](../docs/api-contract.md).

## Quyền sở hữu thư mục (Chống Conflict)
- **`src/`, `tests/`, `package.json`, `package-lock.json`**: **TV2** (Backend & Security)
- **`db/` (`init.sql`, `seed.sql`, `seed-demo.cjs`, `operations.cjs`)**: **TV4** (Database, Docker & CI/CD)

## Chạy cục bộ (Local)
```bash
# 1. Bật PostgreSQL ở thư mục gốc
docker compose up db -d

# 2. Tạo file biến môi trường cho backend (hoặc export DATABASE_URL, JWT_SECRET)
cp ../.env.example .env

# 3. Cài dependency & chạy dev server
cd backend
npm install --no-package-lock
npm run dev
```

Lưu ý: `dotenv` đọc file `.env` từ thư mục làm việc hiện tại (`backend/.env`). Trên Cloud Run, các biến môi trường và secret (`DATABASE_URL`, `JWT_SECRET`, `STORAGE_BUCKET`, `MAX_UPLOAD_MB`) được tiêm tự động qua Secret Manager.

## Kiểm thử
```bash
npm test
```

Kiểm tra health endpoint:
```bash
curl http://localhost:8080/health
```
