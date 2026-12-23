const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const SESSION_KEY = 'coursehub.session';

export function readSession() {
  try {
    const session = JSON.parse(sessionStorage.getItem(SESSION_KEY));
    if (session?.access_token && session.user?.id && ['STUDENT', 'INSTRUCTOR'].includes(session.user.role)) {
      return session;
    }
  } catch {
    // A malformed or unavailable session must never grant access.
  }
  return null;
}

export function saveSession(session) {
  if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else sessionStorage.removeItem(SESSION_KEY);
}

async function request(path, { method = 'GET', body, signal, token } = {}) {
  const headers = new Headers();
  if (token) headers.set('Authorization', 'Bearer ' + token);
  if (body && !(body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(body);
  }

  const timeout = AbortSignal.timeout(body instanceof FormData ? 120000 : 20000);
  let response;
  try {
    response = await fetch(API_BASE + path, {
      method, headers, body, signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    if (error.name === 'TimeoutError') throw new Error('Máy chủ phản hồi quá lâu. Hãy kiểm tra lại dữ liệu trước khi thử lại.');
    throw new Error('Không kết nối được máy chủ. Hãy kiểm tra kết nối và thử lại.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const messages = {
      401: token ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' : 'Email hoặc mật khẩu chưa đúng.',
      403: 'Bạn không có quyền thực hiện thao tác này.',
      409: 'Thông tin này đã được sử dụng.',
      413: 'Tệp vượt quá giới hạn 10 MB.',
      501: 'Máy chủ chưa hỗ trợ chức năng này.',
    };
    const fallback = response.status >= 500
      ? 'Máy chủ tạm thời không khả dụng. Vui lòng thử lại sau.'
      : data?.message || 'Không thể hoàn tất yêu cầu. Vui lòng thử lại.';
    throw Object.assign(new Error(messages[response.status] || fallback), { status: response.status });
  }
  if (!data && method !== 'DELETE') throw new Error('Phản hồi từ máy chủ không hợp lệ.');
  return data;
}

export const checkHealth = (signal) => request('/health', { signal });

export async function authenticate({ full_name, email, password }, register) {
  if (register) {
    await request('/api/v1/auth/register', { method: 'POST', body: { full_name, email, password } });
    return;
  }
  const session = await request('/api/v1/auth/login', { method: 'POST', body: { email, password } });
  if (!session.access_token || !session.user?.id || !['STUDENT', 'INSTRUCTOR'].includes(session.user.role)) {
    throw new Error('Máy chủ chưa trả về đầy đủ thông tin đăng nhập.');
  }
  return { access_token: session.access_token, user: session.user };
}

function rows(data, key) {
  const list = Array.isArray(data) ? data : data?.[key];
  if (!Array.isArray(list)) throw new Error('Chưa đọc được danh sách từ máy chủ.');
  return list;
}

export async function fetchCourses(session, signal) {
  const data = await request('/api/v1/courses', { signal, token: session.access_token });
  return rows(data, 'courses');
}

export async function fetchCourse(session, courseId = 1, signal) {
  const options = { signal, token: session.access_token };
  const student = session.user.role === 'STUDENT';
  const query = 'course_id=' + encodeURIComponent(courseId);
  // Filter on the server to distinguish submission state from OPEN/CLOSED.
  const [syllabus, first, completed] = await Promise.all([
    request('/api/v1/syllabus?' + query, options),
    request('/api/v1/assignments?' + query + (student ? '&status=pending' : ''), options),
    student ? request('/api/v1/assignments?' + query + '&status=completed', options) : [],
  ]);
  const weeks = rows(syllabus, 'weeks').slice().sort((a, b) => a.week_number - b.week_number);
  const assignments = new Map();
  for (const [list, submitted] of [[first, false], [completed, true]]) {
    for (const task of rows(list, 'assignments')) {
      assignments.set(task.id, { ...task, submitted });
    }
  }
  return { weeks, assignments: [...assignments.values()] };
}

export function mutate(session, resource, method, id, body) {
  const suffix = id == null ? '' : '/' + encodeURIComponent(id);
  return request('/api/v1/' + resource + suffix, { method, token: session.access_token, body });
}
