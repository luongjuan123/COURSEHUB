# QA & Load Testing — CourseHub Cloud (Owned by TV5)

> Toàn bộ thư mục `tests/**` thuộc quyền sở hữu của **TV5 (QA, Load Test & Documentation Lead)**.

## 1. Kiểm thử chức năng sau triển khai (T1–T7)
Ghi lại đầy đủ kết quả và ảnh minh chứng (đã che thông tin bí mật) tại `../docs/test-results.md`.

## 2. Kiểm thử tải bằng k6 (+0,25 điểm)
Mô phỏng kịch bản "sát giờ deadline nộp bài" với 20 → 50 → 100 người dùng đồng thời (VU) trong 3 phút.

### Cài đặt & chạy k6
```bash
# Chạy kiểm thử tải vào URL công khai (KHÔNG commit token thật vào script)
k6 run \
  -e BASE_URL=https://your-public-url.example.com \
  -e AUTH_TOKEN=your_student_jwt_token \
  tests/load/k6-deadline-rush.js
```
