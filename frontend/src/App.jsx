import { useEffect, useState } from 'react';
import { checkHealth } from './api/client.js';

const TABS = [
  { id: 'syllabus', label: 'Syllabus 10 tuần' },
  { id: 'assignments', label: 'Bài tập & Nộp bài' },
  { id: 'auth', label: 'Đăng nhập / Đăng ký' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('syllabus');
  const [health, setHealth] = useState({ status: 'checking', database: 'unknown' });

  useEffect(() => {
    checkHealth()
      .then((res) => setHealth(res))
      .catch(() => setHealth({ status: 'offline', database: 'disconnected' }));
  }, []);

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>CourseHub Cloud</h1>
          <p className="subtitle">
            Quản lý Syllabus 10 tuần (Stanford) &amp; Nộp bài tập (Google Classroom)
          </p>
        </div>
        <div className={`health-badge health-${health.status}`}>
          API: {health.status} | DB: {health.database}
        </div>
      </header>

      <nav className="app-nav" aria-label="Điều hướng chính">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={activeTab === tab.id ? 'nav-btn active' : 'nav-btn'}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <main className="app-main">
        {activeTab === 'syllabus' && (
          <section className="card">
            <h2>Lịch trình Syllabus 10 tuần (TV3 TODO)</h2>
            <p>
              Hiển thị bảng 10 tuần học, chủ đề, tài liệu/slide và bài tập đính kèm từ{' '}
              <code>GET /api/v1/syllabus</code>. Giảng viên có quyền Thêm/Sửa/Xóa tuần học.
            </p>
          </section>
        )}

        {activeTab === 'assignments' && (
          <section className="card">
            <h2>Bài tập &amp; Nộp bài (TV3 TODO)</h2>
            <p>
              Hỗ trợ bộ lọc trạng thái <strong>Chưa nộp</strong> (<code>?status=pending</code>) và{' '}
              <strong>Đã nộp</strong> (<code>?status=completed</code>), nộp file PDF/ZIP tối đa 10 MB
              hoặc URL + ghi chú qua <code>/api/v1/submissions</code>.
            </p>
          </section>
        )}

        {activeTab === 'auth' && (
          <section className="card">
            <h2>Đăng nhập / Đăng ký (TV3 TODO)</h2>
            <p>
              Kết nối <code>POST /api/v1/auth/login</code> và{' '}
              <code>POST /api/v1/auth/register</code>, lưu JWT Bearer Token và phân biệt vai trò{' '}
              <code>INSTRUCTOR</code> / <code>STUDENT</code>.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
