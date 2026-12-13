# Checklist Kiểm duyệt & Theo dõi Sản phẩm Nộp (Owned by TV5 & TV1)

> Rà soát toàn bộ 11 tiêu chí bắt buộc trước hạn nộp tối thiểu **48 giờ**.

---

## 1. Checklist 11 tiêu chí bắt buộc trước khi nộp (Mục 12 Đề bài)

| STT | Hạng mục kiểm duyệt bắt buộc | Trạng thái | Người xác nhận |
| :-: | :--- | :-: | :--- |
| 1 | URL công khai truy cập được bình thường từ mạng ngoài (HTTPS). | `[ ] Đạt` | |
| 2 | Tài khoản demo (Giảng viên & Sinh viên) và dữ liệu mẫu hoạt động đúng. | `[ ] Đạt` | |
| 3 | Repository Git không chứa mật khẩu, access key, private key hay file `.env`. | `[ ] Đạt` | |
| 4 | Docker image build và chạy thành công độc lập trên máy khác. | `[ ] Đạt` | |
| 5 | Database lưu dữ liệu bền vững và file nộp bài còn nguyên sau khi restart (T4). | `[ ] Đạt` | |
| 6 | Endpoint `/health` trả về mã HTTP 200 và trạng thái hợp lệ. | `[ ] Đạt` | |
| 7 | Có log ứng dụng tập trung và tối thiểu 1 thông tin giám sát (CPU/RAM/Request). | `[ ] Đạt` | |
| 8 | Sơ đồ kiến trúc (`docs/architecture.png`) trong báo cáo & README khớp 100% thực tế. | `[ ] Đạt` | |
| 9 | `README.md` đủ 9 mục để một thành viên khác triển khai lại từ đầu được. | `[ ] Đạt` | |
| 10 | Báo cáo PDF 10–20 trang có đủ bảng kiểm thử T1–T7, minh chứng và dự toán chi phí. | `[ ] Đạt` | |
| 11 | Đã chuẩn bị sẵn kịch bản/lệnh dọn sạch toàn bộ tài nguyên tính phí sau khi chấm. | `[ ] Đạt` | |

---

## 2. Danh mục 6 sản phẩm nộp cuối kỳ (Mục 7 Đề bài)
- [ ] **1. Link Repository Git công khai** (đã gắn tag/release, sạch secret & `.env`)
- [ ] **2. Link ứng dụng đang hoạt động trên Internet** (HTTPS, có sẵn 2 tài khoản demo + 10 tuần mẫu)
- [ ] **3. Báo cáo PDF (10–20 trang)** đủ 9 nội dung quy định
- [ ] **4. Slide thuyết trình (12–15 slide)** chia rõ phần trình bày cho 5 thành viên
- [ ] **5. Video demo (5–7 phút)** theo kịch bản chuẩn
- [ ] **6. Bảng phân công & tỷ lệ đóng góp** có xác nhận của cả 5 thành viên

---

## 3. Theo dõi 5 hạng mục điểm cộng (+1,75 điểm)
- [ ] Pipeline CI/CD tự động bằng GitHub Actions (`.github/workflows/ci-cd.yml`) — **+0,5đ**
- [ ] Infrastructure as Code bằng Terraform (`terraform/`) — **+0,5đ**
- [ ] HTTPS và Tên miền tùy chỉnh — **+0,25đ**
- [ ] Sao lưu và khôi phục Database được kiểm chứng — **+0,25đ**
- [ ] Kiểm thử tải k6 và phân tích kết quả (`tests/load/k6-deadline-rush.js`) — **+0,25đ**
