import { useCallback, useEffect, useState } from 'react';
import { fetchCourse, fetchCourses, mutate, readSession, saveSession } from './api/client';
import { isClosed, readStored, safeUrl, titleOf } from './course';
import { Header, Footer, Dialog, Empty } from './components/Shared';
import { Catalog, CourseSwitcher, Dashboard, Deadlines, Finder } from './components/Course';
import { Auth, Editor, Form, Submission } from './components/Forms';
import { TaskDetails, WeekDetails } from './components/Details';
import Icon from './components/Icon';

const titles = {
  search: 'Tìm kiếm', alerts: 'Hạn nộp sắp tới',
  task: 'Chi tiết bài tập', deleteWeek: 'Xóa tuần học?', deleteTask: 'Xóa bài tập?',
  deleteSubmission: 'Xóa bài nộp?', lesson: 'Tài liệu học tập',
};

function AuthScreen({ authView, setAuthView, login }) {
  const [busy, setBusy] = useState(false);
  const register = authView.mode === 'register';
  const switchMode = (mode) => setAuthView({ mode, message: null });

  return (
    <section className="auth-screen">
      <div className="panel auth-card">
        <div className="auth-heading">
          <div className="eyebrow"><Icon name="cap" size={18} />Cloud Computing</div>
          <h1>{register ? 'Đăng ký sinh viên' : 'Đăng nhập CourseHub'}</h1>
          <p className="auth-subtitle">
            {register
              ? 'Tạo tài khoản sinh viên để theo dõi lịch học và nộp bài tập.'
              : 'Vui lòng đăng nhập để truy cập lịch học, bài tập và tài liệu học phần.'}
          </p>
        </div>
        <div className="filters auth-tabs" role="group" aria-label="Chọn hình thức truy cập">
          <button type="button" disabled={busy} aria-pressed={!register} onClick={() => switchMode('login')}>
            Đăng nhập
          </button>
          <button type="button" disabled={busy} aria-pressed={register} onClick={() => switchMode('register')}>
            Đăng ký sinh viên
          </button>
        </div>
        <Auth
          key={authView.mode}
          busy={busy}
          setBusy={setBusy}
          register={register}
          open={(mode, message = null) => setAuthView({ mode, message })}
          login={login}
          message={authView.message}
        />
      </div>
    </section>
  );
}

function CourseDialog({ view: { type, item }, model, close, toggle, save }) {
  const [busy, setBusy] = useState(false);
  const form = { busy, setBusy };
  const { open } = model;
  let title = titles[type];
  let content;
  switch (type) {
    case 'search':
      content = <Finder model={model} />;
      break;
    case 'alerts':
      content = <Deadlines upcoming={model.upcoming} open={open} />;
      break;
    case 'week':
      title = 'Tuần ' + item.week_number;
      content = <WeekDetails week={item} model={model} toggle={toggle} />;
      break;
    case 'lesson':
      content = (
        <>
          <h3>{titleOf(item)}</h3>
          <p className="description">{item.lesson}</p>
          <button className="link" onClick={() => open('week', item)}>Xem tuần {item.week_number} <Icon name="arrow" size={16} /></button>
        </>
      );
      break;
    case 'task':
      content = <TaskDetails task={item} model={model} />;
      break;
    case 'editWeek':
    case 'editTask':
      title = (item ? 'Chỉnh sửa ' : 'Thêm ') + (type === 'editWeek' ? 'tuần học' : 'bài tập');
      content = <Editor {...form} item={item} model={model} save={save} weekMode={type === 'editWeek'} />;
      break;
    case 'submit':
      title = item.submitted ? 'Cập nhật bài nộp' : 'Nộp bài';
      content = <Submission {...form} model={model} task={item} save={save} />;
      break;
    case 'deleteWeek':
    case 'deleteTask':
    case 'deleteSubmission': {
      const submission = type === 'deleteSubmission';
      const week = type === 'deleteWeek';
      const resource = submission ? 'submissions' : week ? 'syllabus' : 'assignments';
      const remove = () => {
        if (submission && isClosed(item)) throw new Error('Đã hết hạn thay đổi bài nộp.');
        return save(resource, 'DELETE', submission ? item.submission.id : item.id);
      };
      content = (
        <Form {...form} cancel={close} label="Xác nhận xóa" danger submit={remove}>
          <strong>{item.title}</strong>
          <p>{submission ? 'Bài tập sẽ chuyển về trạng thái Chưa nộp.'
            : week ? 'Tất cả bài tập và bài nộp thuộc tuần này cũng sẽ bị xóa.'
              : 'Tất cả bài nộp của bài tập này cũng sẽ bị xóa.'} Thao tác này không thể hoàn tác.</p>
        </Form>
      );
      break;
    }
  }
  return <Dialog title={title} close={close} busy={busy}>{content}</Dialog>;
}

function useNavigation() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    function navigate() {
      setHash(location.hash);
      window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
  const [name, status] = hash.slice(1).split('/');
  return {
    page: ['weeks', 'tasks', 'materials'].includes(name) ? name : 'home',
    filter: ['pending', 'completed'].includes(status) ? status : 'all',
  };
}

export default function App() {
  const [session, setSession] = useState(readSession);
  const [authView, setAuthView] = useState({ mode: 'login', message: null });
  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState(() => Number(readStored(sessionStorage, 'coursehub.courseId', 1)) || 1);
  const [course, setCourse] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [view, setView] = useState(null);
  const [toast, setToast] = useState('');
  const [now, setNow] = useState(Date.now);
  const [seen, setSeen] = useState('');
  const { page, filter } = useNavigation();

  const instructor = session?.user.role === 'INSTRUCTOR';
  const activeCourse = courses.find(c => c.id === courseId) || courses[0] || null;
  const effectiveCourseId = activeCourse?.id ?? courseId;
  const [progress, setProgress] = useState(() => readStored(localStorage, 'coursehub.progress', {}));
  const done = session ? (progress[session.user.id] ?? []) : [];
  const weeks = course?.weeks || [];
  const current = weeks.find(w => !done.includes(w.id));
  const assignments = [...(course?.assignments ?? [])].sort((a, b) => Date.parse(a.due_date) - Date.parse(b.due_date));
  const upcoming = assignments.filter(a => (instructor || !a.submitted) && !isClosed(a, now));
  const alertKey = upcoming.map(task => task.id + task.due_date).join();
  const materials = weeks.filter(week => week.lesson || safeUrl(week.slide_url));

  function open(type, item) {
    if (type === 'alerts') setSeen(alertKey);
    setView({ type, item });
  }

  function selectCourse(nextId) {
    if (nextId === effectiveCourseId) return;
    setCourseId(nextId);
    try {
      sessionStorage.setItem('coursehub.courseId', JSON.stringify(nextId));
    } catch {
      // Ignore storage errors when persisting selected course.
    }
    setCourse(null);
    setSeen('');
    setView(null);
  }

  const model = {
    courses, activeCourse, selectCourse,
    weeks, current, done, assignments, upcoming, materials, instructor, open,
  };

  const logout = useCallback((message) => {
    saveSession(null);
    setCourses([]);
    setCourse(null);
    setSession(null);
    setLoadError('');
    setView(null);
    setAuthView({ mode: 'login', message: message ? { message } : null });
    location.hash = 'home';
  }, []);

  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    fetchCourses(session, controller.signal).then(list => {
      if (controller.signal.aborted) return;
      setCourses(list);
      if (list.length > 0 && !list.some(c => c.id === courseId)) {
        setCourseId(list[0].id);
        try {
          sessionStorage.setItem('coursehub.courseId', JSON.stringify(list[0].id));
        } catch {
          // Ignore storage errors.
        }
      }
    }).catch(error => {
      if (controller.signal.aborted) return;
      if (error.status === 401) logout(error.message);
      else setLoadError(error.message);
    });
    return () => controller.abort();
  }, [session, refresh, courseId, logout]);

  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    setLoadError('');
    fetchCourse(session, effectiveCourseId, controller.signal).then(data => {
      if (!controller.signal.aborted) setCourse(data);
    }).catch(error => {
      if (controller.signal.aborted) return;
      if (error.status === 401) logout(error.message);
      else setLoadError(error.message);
    });
    return () => controller.abort();
  }, [session, effectiveCourseId, refresh, logout]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    function shortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (session && !view) setView({ type: 'search' });
      }
    }
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, [session, view]);

  function login(next) {
    saveSession(next);
    setSession(next);
    setAuthView({ mode: 'login', message: null });
    setView(null);
    setSeen('');
    location.hash = 'home';
  }

  function toggle(id) {
    const marked = done.includes(id);
    const next = marked ? done.filter(n => n !== id) : [...done, id];
    setView(null);
    try {
      const result = { ...progress, [session.user.id]: next };
      setProgress(result);
      localStorage.setItem('coursehub.progress', JSON.stringify(result));
      setToast(marked ? 'Đã bỏ đánh dấu hoàn thành' : 'Đã hoàn thành tuần học');
    } catch {
      setToast('Trình duyệt không cho phép lưu tiến độ sau khi tải lại.');
    }
  }

  async function save(resource, method, id, data) {
    try {
      await mutate(session, resource, method, id, data);
    } catch (error) {
      if (error.status === 401) return logout(error.message);
      throw error;
    }
    setCourse(null);
    setRefresh(value => value + 1);
    setView(null);
    const action = method === 'DELETE' ? 'Đã xóa' : method === 'PUT' ? 'Đã cập nhật' : 'Đã thêm';
    const message = resource === 'submissions'
      ? method === 'POST' ? 'Đã nộp bài' : action + ' bài nộp'
      : action + (resource === 'syllabus' ? ' tuần học' : ' bài tập');
    setToast(message);
  }

  return (
    <>
      <Header {...model} page={page} user={session?.user} unread={alertKey !== seen && upcoming.length > 0}
        logout={() => logout('Bạn đã đăng xuất.')} />
      <main className="wrap">
        {!session ? (
          <AuthScreen authView={authView} setAuthView={setAuthView} login={login} />
        ) : (
          <>
            {courses.length > 0 && (
              <CourseSwitcher courses={courses} activeCourse={activeCourse} instructor={instructor} selectCourse={selectCourse} />
            )}
            {loadError ? (
              <section className="panel">
                <Empty icon="info">
                  <p role="alert">{loadError}</p>
                  <button className="secondary" onClick={() => setRefresh(value => value + 1)}>Thử lại</button>
                </Empty>
              </section>
            ) : !course ? <div role="status" className="loading">Đang tải học phần…</div>
              : page === 'home' ? <Dashboard model={model} />
                : <Catalog key={page + '-' + effectiveCourseId} page={page} filter={instructor ? 'all' : filter} model={model} />}
          </>
        )}
      </main>
      <Footer />
      {session && view && <CourseDialog key={view.type} view={view} model={model} close={() => setView(null)}
        save={save} toggle={toggle} />}
      {toast && <div className="toast" role="status"><Icon name="done" size={18} />{toast}</div>}
    </>
  );
}
