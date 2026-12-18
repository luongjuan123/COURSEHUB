// Preview data stays in the current tab. No demo operation calls the API.
const topics = [
  ['Tổng quan Cloud Computing & Kiến trúc 3 tầng', 'Phân biệt IaaS, PaaS, SaaS và thiết kế kiến trúc cho CourseHub Cloud.', 'Tách giao diện, xử lý nghiệp vụ và lưu trữ thành ba tầng. Trình duyệt gửi yêu cầu đến API. Chỉ API được kết nối trực tiếp với cơ sở dữ liệu.'],
  ['REST API, Xác thực JWT & Phân quyền', 'Xây dựng API theo chuẩn REST và phân quyền sinh viên, giảng viên.', 'Sau khi xác thực mật khẩu, API cấp JWT cho người dùng. Mỗi yêu cầu đến tài nguyên riêng cần gửi token. Máy chủ kiểm tra cả vai trò lẫn quyền sở hữu dữ liệu.'],
  ['Cơ sở dữ liệu quan hệ & Managed PostgreSQL', 'Thiết kế lược đồ dữ liệu và kết nối cơ sở dữ liệu trên đám mây.', 'Mỗi tuần có nhiều bài tập. Mỗi bài tập có nhiều bài nộp. Ràng buộc duy nhất trên cặp mã sinh viên và mã bài tập ngăn tạo bản ghi trùng.'],
  ['Đóng gói ứng dụng với Multi-stage Docker', 'Tối ưu Docker image với Alpine, người dùng non-root và Docker Compose.', 'Dùng một giai đoạn riêng để build giao diện React. Chỉ chép thư mục dist vào image chạy Node.js. So sánh kích thước image và kiểm tra ứng dụng trên máy thứ hai.'],
  ['Triển khai Serverless & Object Storage', 'Đưa container lên Cloud Run hoặc ECS và lưu bài nộp trong bucket riêng tư.', 'Container có thể bị thay thế khi triển khai phiên bản mới. Lưu tệp trong Object Storage và ghi khóa của đối tượng vào PostgreSQL để dữ liệu tồn tại qua các lần triển khai.'],
  ['Bảo mật Cloud, Secret Manager & HTTPS', 'Phân quyền IAM, cấu hình mạng và thiết lập HTTPS.', 'Mỗi dịch vụ chỉ nên có các quyền cần thiết. Tách bí mật khỏi mã nguồn và image, giới hạn truy cập cơ sở dữ liệu trong mạng riêng.'],
  ['Structured Logging & Monitoring', 'Theo dõi độ trễ, CPU, RAM, tỉ lệ lỗi và chi phí.', 'Ghi log JSON cho từng yêu cầu gồm thời gian, đường dẫn, mã phản hồi và độ trễ. Dùng các trường này để phát hiện đột biến lỗi theo thời gian.'],
  ['CI/CD & Infrastructure as Code', 'Tự động hóa triển khai với GitHub Actions và Terraform.', 'Chạy kiểm thử trước khi tạo image. Gắn thẻ image theo phiên bản, xem trước thay đổi hạ tầng bằng terraform plan rồi mới triển khai.'],
  ['Sao lưu, khôi phục & Kiểm thử tải', 'Khôi phục dữ liệu trên môi trường riêng và đo độ trễ với k6.', 'Đối chiếu dữ liệu sau khôi phục với bản gốc. Trong bài kiểm thử tải, P95 mô tả ngưỡng thời gian phản hồi của 95% yêu cầu.'],
  ['Bảo vệ đồ án & Dọn dẹp tài nguyên', 'Tổng duyệt, trình diễn hệ thống và rà soát chi phí.', 'Trình diễn luồng nộp bài, xác minh tính bền vững của dữ liệu, lưu lại minh chứng và kiểm kê tài nguyên phát sinh phí.'],
];

const labs = [
  [1, 'Khởi tạo Git Repo & Chống Conflict', 'Thiết lập nhánh, quy tắc bỏ qua tệp và phân công vai trò.', -19],
  [2, 'Xây dựng API Auth & Syllabus', 'Hoàn thiện xác thực, kiểm tra kết nối và quản lý lịch trình học.', -12],
  [4, 'Đóng gói Docker Multi-stage', 'Tạo image chạy độc lập trên hai máy khác nhau. Nộp báo cáo kèm ảnh chụp kết quả kiểm thử.', 2],
  [5, 'Triển khai MVP lên Cloud Run / ECS', 'Cung cấp URL HTTPS công khai và kiểm thử kết nối với cơ sở dữ liệu.', 9],
  [7, 'Logging, Monitoring & CI/CD', 'Gửi ảnh chụp bảng giám sát bốn chỉ số và kết quả chạy GitHub Actions.', 23],
  [9, 'Kiểm thử tải k6 & Backup/Restore DB', 'Thực hiện T1–T7 và báo cáo P95 với 100 người dùng ảo.', 37],
];

export function previewCourse() {
  const weeks = topics.map(([title, description, lesson], i) => ({
    id: i + 1, week_number: i + 1, title, description, lesson,
  }));
  const assignments = labs.map(([week_id, name, description, days], i) => {
    const due = new Date();
    due.setDate(due.getDate() + days);
    due.setHours(23, 59, 0, 0);
    const submitted = i < 2;
    return {
      id: i + 1, week_id, title: 'Lab 0' + (i + 1) + ' — ' + name, description,
      due_date: due.toISOString(), status: 'OPEN', submitted,
      submission: submitted ? {
        id: i + 1, file_key: 'Lab-0' + (i + 1) + '.pdf', note: 'Báo cáo thực hành',
        submitted_at: new Date(due.getTime() - 3600000).toISOString(),
      } : null,
    };
  });
  return { weeks, assignments };
}

export function updatePreview(course, resource, method, id, data) {
  if (resource === 'submissions') {
    const assignments = course.assignments.map(task => {
      if (method === 'POST' ? task.id !== data.assignment_id : task.submission?.id !== id) return task;
      const submission = method === 'DELETE' ? null : {
        id: id ?? Date.now(), submission_url: data.submission_url, note: data.note,
        file_key: data.file?.name, submitted_at: new Date().toISOString(),
      };
      return { ...task, submitted: Boolean(submission), submission };
    });
    return { ...course, assignments };
  }

  const key = resource === 'syllabus' ? 'weeks' : 'assignments';
  let items = course[key];
  if (method === 'POST') {
    const item = { id: Date.now(), ...data };
    if (key === 'assignments') Object.assign(item, { status: 'OPEN', submitted: false });
    items = [...items, item];
  } else if (method === 'PUT') {
    items = items.map(item => item.id === id ? { ...item, ...data } : item);
  } else {
    items = items.filter(item => item.id !== id);
  }
  if (key === 'assignments') return { ...course, assignments: items };
  return {
    weeks: items.sort((a, b) => a.week_number - b.week_number),
    assignments: method === 'DELETE' ? course.assignments.filter(a => a.week_id !== id) : course.assignments,
  };
}
