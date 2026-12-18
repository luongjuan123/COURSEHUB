# CourseHub Cloud · Frontend

Giao diện tiếng Việt của học phần Điện toán đám mây, dùng React 18 và Vite 5. Mã nguồn và tài nguyên của TV3 nằm trong `frontend/`.

## Chạy trên máy cá nhân

Từ thư mục gốc của dự án, dùng Node.js 20 trở lên và chạy các lệnh sau.

```sh
cd frontend
npm install --no-package-lock
npm run dev
```

Mở [CourseHub](http://localhost:5173). Lệnh `npm run build` tạo thư mục `dist/` cho Docker. Có thể dùng `npm run preview` để xem bản build.

## Thử giao diện

- Khi chưa đăng nhập, ứng dụng hiển thị bản **Demo** với 10 tuần, 6 bài thực hành và 2 bài đã nộp. Chọn ảnh đại diện ở góc trên bên phải để đổi giữa sinh viên và giảng viên hoặc để đăng nhập, đăng ký.
- Chọn **Tiếp tục học** để xem tuần đầu tiên chưa hoàn thành. Dùng **Ctrl + K** hoặc **⌘ + K** để tìm theo chủ đề, tuần hay tên bài tập. Có thể gõ tiếng Việt không dấu.
- Sinh viên lọc bài tập theo trạng thái, nộp liên kết HTTP(S) hoặc một tệp PDF/ZIP tối đa 10 MB và thêm ghi chú. Có thể thay thế hoặc xóa bài nộp trước hạn nếu bài tập còn mở.
- Giảng viên có thể thêm, sửa, xóa bài tập và tuần học. Số tuần từ 1 đến 10 phải duy nhất. Để thử tạo tuần khi danh sách đã đủ 10 tuần, hãy dùng bản demo.
- Trong demo, thay đổi và tiến độ được lưu theo thẻ trình duyệt. Khi chọn tệp chỉ có tên tệp được ghi nhận. Đóng thẻ để kết thúc phiên demo. Dữ liệu mẫu không được gửi lên API.
- Sau khi đăng nhập, giao diện dùng vai trò và dữ liệu từ máy chủ. Phiên đăng nhập được giữ trong `sessionStorage` và xóa khi đăng xuất hoặc khi API trả 401. Dấu hoàn thành tuần lưu theo mã người dùng trong `localStorage` trên trình duyệt đó. Trạng thái nộp bài do máy chủ quản lý.

## Kết nối API

Vite chuyển tiếp `/api` và `/health` đến `http://localhost:8080` theo mặc định. Trong Docker, giao diện production gọi cùng nguồn với backend. Khi cần dùng một máy chủ riêng, đặt `VITE_API_BASE_URL` thành địa chỉ gốc, không kèm `/api/v1`.

Các route nghiệp vụ trên bản backend khởi tạo trả HTTP 501. `/health` chỉ kiểm tra kết nối của dịch vụ với cơ sở dữ liệu. Lỗi xác thực hay lỗi khi nộp bài thật luôn được báo cho người dùng.

### Điểm cần đối chiếu với TV2

[Hợp đồng API](../docs/api-contract.md) quy định route và trường dữ liệu nhưng chưa mô tả đầy đủ cấu trúc phản hồi danh sách và tên phần tệp multipart. Các giả định dưới đây được tập trung ở [client.js](src/api/client.js) và [Forms.jsx](src/components/Forms.jsx).

- Danh sách tuần và bài tập có thể là mảng trực tiếp hoặc mảng trong `weeks` và `assignments`. Giao diện ghép theo `week_id`. Hạn nộp gửi theo ISO 8601 UTC và hiển thị theo múi giờ trình duyệt.
- Với sinh viên, giao diện lấy riêng `?status=pending` và `?status=completed`. Với giảng viên, giao diện lấy danh sách không lọc.
- Để sửa, xóa hoặc xem chi tiết bài đã nộp, giao diện đọc bản ghi `submission` gắn với bài tập đã hoàn thành. Khi không có `submission.id`, giao diện ẩn thao tác sửa và xóa. Mã bài tập và mã bài nộp là hai mã riêng biệt.
- Yêu cầu có tệp dùng `multipart/form-data` với `assignment_id`, `file`, `note`. Yêu cầu nộp liên kết dùng JSON với `assignment_id`, `submission_url`, `note`. Trình duyệt tự tạo multipart boundary.

## Tài nguyên

Phông chữ [Inter](https://fonts.google.com/specimen/Inter) và [giấy phép OFL](public/Inter-OFL.txt) được đóng gói cùng ứng dụng. Minh họa học phần nằm trong [cloud-course.webp](src/assets/cloud-course.webp). Biểu tượng SVG được khai báo trong [Icon.jsx](src/components/Icon.jsx).
