# Frontend — CourseHub Cloud Web UI (Owned by TV3)

## Quyền sở hữu
- Toàn bộ thư mục `frontend/**` do **TV3 (Frontend & UX Developer)** phụ trách.
- Không sửa `backend/**`, `Dockerfile`, `docker-compose.yml`, hay `terraform/**`.
- Mọi lời gọi API phải khớp 100% với `../docs/api-contract.md`.

## Chạy cục bộ (Local)
```bash
cd frontend
npm install
npm run dev
```

Ứng dụng chạy mặc định tại `http://localhost:5173` và proxy `/api/*` + `/health` sang Backend `http://localhost:8080`.
