import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { checkHealth } from '../api/client';

const pages = [
  ['home', 'grid', 'Tổng quan'],
  ['weeks', 'book', 'Lịch học'],
  ['tasks', 'task', 'Bài tập'],
  ['materials', 'folder', 'Tài liệu'],
];

export function Header({ page, user, demo, instructor, unread, open, switchRole, logout }) {
  const [menu, setMenu] = useState(false);
  const wrapper = useRef(null);
  useEffect(() => {
    function dismiss(event) {
      if (!wrapper.current?.contains(event.target) || event.key === 'Escape') setMenu(false);
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', dismiss);
    };
  }, []);

  const name = user?.full_name || (instructor ? 'Hoàng Nam' : 'Minh Anh');
  const initials = name.trim().split(/\s+/).slice(-2).map(word => word[0]).join('').toUpperCase();

  return (
    <header className="top">
      <div className="wrap bar">
        <a className="brand" href="#home">
          <img alt="" width="41" height="38" src="/coursehub.svg" />
          <span>Course<b>Hub</b></span>
        </a>
        <nav aria-label="Điều hướng chính">
          {pages.map(([key, icon, label]) => (
            <a key={key} href={'#' + key} aria-current={key === page ? 'page' : undefined}>
              <Icon name={icon} size={19} />{label}
            </a>
          ))}
        </nav>
        <div className="tools">
          <button className="icon-btn" aria-label="Tìm kiếm" title="Tìm kiếm (Ctrl + K)" onClick={() => open('search')}>
            <Icon name="search" size={22} />
          </button>
          <button className="icon-btn" aria-label="Thông báo" onClick={() => open('alerts')}>
            <Icon name="bell" size={22} />{unread && <i className="dot" />}
          </button>
          <div className="profile" ref={wrapper}>
            <button className="identity" aria-label={'Tài khoản ' + name + (demo ? ' · Demo' : '')}
              aria-expanded={menu} onClick={() => setMenu(!menu)}>
              <span className="avatar">{initials}</span>
              <span className="profile-text">
                <strong>{name}</strong>
                <small>{instructor ? 'Giảng viên' : 'Sinh viên'}{demo && <span className="demo-label">Demo</span>}</small>
              </span>
              <Icon name="down" size={16} />
            </button>
            {menu && (
              <div className="popover" onClick={() => setMenu(false)}>
                {demo ? (
                  <>
                    <p>{instructor ? 'Giảng viên' : 'Sinh viên'} · Dữ liệu demo chỉ lưu trong thẻ này.</p>
                    <button onClick={() => open('login')}><Icon name="login" />Đăng nhập</button>
                    <button onClick={() => open('register')}><Icon name="plus" />Đăng ký sinh viên</button>
                    <button onClick={switchRole}><Icon name="switch" />Xem vai trò {instructor ? 'sinh viên' : 'giảng viên'}</button>
                  </>
                ) : (
                  <>
                    <p>{name} · {user.email}</p>
                    <button onClick={logout}><Icon name="login" />Đăng xuất</button>
                  </>
                )}
              </div>
            )}
          </div>
          {demo && <button className="sign-in" onClick={() => open('login')}>Đăng nhập</button>}
        </div>
      </div>
    </header>
  );
}

export function Footer({ demo, open }) {
  const [status, setStatus] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    checkHealth(controller.signal)
      .then(data => setStatus(data.status === 'ok' && data.database === 'connected' ? 'online' : 'offline'))
      .catch(() => { if (!controller.signal.aborted) setStatus('offline'); });
    return () => controller.abort();
  }, []);
  return (
    <footer className="wrap">
      <span>CourseHub Cloud</span>
      {demo && <span>Bản demo · <button className="link" onClick={() => open('login')}>Đăng nhập</button></span>}
      <span className={'connection ' + status}>{status === 'online' ? 'Máy chủ đã kết nối' : status ? 'Máy chủ ngoại tuyến' : 'Đang kết nối'}</span>
    </footer>
  );
}

export function Dialog({ title, close, busy, children }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    element.querySelector('[data-focus]')?.focus();
    return () => element.close();
  }, []);
  return (
    <dialog ref={dialog} aria-labelledby="dialog-title" onCancel={event => {
      event.preventDefault();
      if (!busy) close();
    }} onClick={event => {
      if (!busy && event.target === dialog.current) close();
    }}>
      <div className="dialog-body">
        <div className="section-heading">
          <h2 id="dialog-title">{title}</h2>
          <button className="icon-btn" disabled={busy} onClick={close} aria-label="Đóng"><Icon name="close" /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Empty({ children, icon = 'folder' }) {
  return <div className="empty"><Icon name={icon} size={30} />{children}</div>;
}

export function SearchBox({ query, setQuery, placeholder, focus }) {
  return (
    <div className="search-box">
      <Icon name="search" size={18} />
      <input type="search" value={query} data-focus={focus || undefined} placeholder={placeholder}
        aria-label={placeholder} onChange={event => setQuery(event.target.value)} />
    </div>
  );
}
