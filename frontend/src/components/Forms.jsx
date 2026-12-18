import { useState } from 'react';
import { fileError, isClosed, localDateTime, safeUrl } from '../course';
import { authenticate } from '../api/client';
import Icon from './Icon';

export function Form({ busy, setBusy, submit, children, label, danger, cancel, disabled }) {
  const [error, setError] = useState('');
  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    setBusy(true);
    try {
      await submit(values);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={handleSubmit} onChange={() => setError('')}>
      <fieldset disabled={busy}>
        {children}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          {cancel && <button className="secondary" type="button" onClick={cancel}>Hủy</button>}
          <button disabled={disabled} className={danger ? 'primary danger' : 'primary'}>{busy ? 'Đang xử lý…' : label}</button>
        </div>
      </fieldset>
    </form>
  );
}

export function Auth({ register, open, login, message, ...form }) {
  const [show, setShow] = useState(false);
  async function submit({ email, password, full_name }) {
    if (register && !full_name.trim()) throw new Error('Vui lòng nhập họ và tên.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Email không hợp lệ.');
    if (register && password.length < 8) throw new Error('Mật khẩu cần ít nhất 8 ký tự.');
    const session = await authenticate({ full_name: full_name?.trim(), email: email.trim(), password }, register);
    if (register) open('login', { email, message: 'Đăng ký thành công. Đăng nhập để bắt đầu học.' });
    else login(session);
  }
  return (
    <Form {...form} label={register ? 'Tạo tài khoản' : 'Đăng nhập'} submit={submit}>
      {message?.message && <p className="notice" role="status">{message.message}</p>}
      {register && <label>Họ và tên<input name="full_name" data-focus required maxLength="120" autoComplete="name" /></label>}
      <label>Email<input name="email" type="email" defaultValue={message?.email} data-focus={!register || undefined}
        placeholder="ban@truong.edu.vn" required maxLength="150" autoComplete="email" /></label>
      <label>Mật khẩu
        <span className="password">
          <input name="password" type={show ? 'text' : 'password'} required
            autoComplete={register ? 'new-password' : 'current-password'} placeholder={register ? 'Ít nhất 8 ký tự' : 'Nhập mật khẩu'} />
          <button type="button" className="icon-btn" aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={() => setShow(!show)}>
            <Icon name={show ? 'hide' : 'eye'} />
          </button>
        </span>
      </label>
      <button className="link" type="button" onClick={() => open(register ? 'login' : 'register')}>
        {register ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Đăng ký sinh viên'}
      </button>
    </Form>
  );
}

export function Editor({ weekMode, item, model, save, ...form }) {
  const { weeks } = model;
  const available = Array.from({ length: 10 }, (_, i) => i + 1)
    .filter(n => !weeks.some(w => w.week_number === n));
  function submit(values) {
    const title = values.title.trim();
    const description = values.description.trim();
    if (!title || (!weekMode && !description)) throw new Error('Vui lòng điền đầy đủ thông tin bắt buộc.');
    const data = { title, description };
    if (weekMode) {
      if (!item) data.week_number = Number(values.week_number);
      data.slide_url = values.slide_url.trim() || null;
      if (data.slide_url && !safeUrl(data.slide_url)) throw new Error('Liên kết slide phải bắt đầu bằng http:// hoặc https://.');
    } else {
      data.week_id = Number(values.week_id);
      data.due_date = new Date(values.due_date).toISOString();
    }
    return save(weekMode ? 'syllabus' : 'assignments', item ? 'PUT' : 'POST', item?.id, data);
  }

  return (
    <Form {...form} submit={submit} label={item ? 'Lưu thay đổi' : weekMode ? 'Tạo tuần học' : 'Tạo bài tập'}>
      {weekMode && !item && <label>Tuần học
        <select name="week_number" required>{available.map(n => <option key={n} value={n}>Tuần {n}</option>)}</select>
      </label>}
      {!weekMode && <label>Tuần học
        <select name="week_id" defaultValue={item?.week_id} required>
          {weeks.map(w => <option key={w.id} value={w.id}>Tuần {w.week_number}</option>)}
        </select>
      </label>}
      <label>Tiêu đề<input data-focus name="title" required maxLength="200" defaultValue={item?.title} /></label>
      <label>Mô tả<textarea rows="4" name="description" required={!weekMode} defaultValue={item?.description} /></label>
      {weekMode ? (
        <label>Liên kết slide (tùy chọn)<input type="url" name="slide_url" placeholder="https://…" defaultValue={item?.slide_url} /></label>
      ) : (
        <label>Hạn nộp theo giờ địa phương
          <input name="due_date" type="datetime-local" required defaultValue={item && localDateTime(item.due_date)} />
        </label>
      )}
    </Form>
  );
}

export function Submission({ task, model, save, ...form }) {
  const existing = task.submission;
  const [mode, setMode] = useState(existing?.submission_url ? 'url' : 'file');
  const [file, setFile] = useState(null);
  const [fileIssue, setFileIssue] = useState('');
  const [dragging, setDragging] = useState(false);

  function select(files) {
    setDragging(false);
    if (!files.length) return;
    const issue = files.length === 1 ? fileError(files[0]) : 'Mỗi lần chỉ được chọn một tệp.';
    setFileIssue(issue);
    setFile(issue ? null : files[0]);
  }

  async function submit({ submission_url, note }) {
    if (isClosed(task)) throw new Error('Đã hết hạn nộp bài.');
    const data = { assignment_id: task.id, note: note.trim() };
    let body = data;
    if (mode === 'url') {
      if (!safeUrl(submission_url)) throw new Error('Hãy nhập liên kết bắt đầu bằng http:// hoặc https://.');
      data.submission_url = submission_url.trim();
    } else {
      if (fileIssue || fileError(file)) throw new Error(fileIssue || fileError(file));
      data.file = file;
      if (!model.demo) {
        body = new FormData();
        Object.entries(data).forEach(([key, value]) => body.append(key, value));
      }
    }
    return save('submissions', task.submitted ? 'PUT' : 'POST', existing?.id, body);
  }
  return (
    <Form {...form} submit={submit} disabled={mode === 'file' && !!fileIssue}
      label={task.submitted ? 'Cập nhật bài nộp' : 'Nộp bài'}>
      <strong>{task.title}</strong>
      {model.demo && <p className="notice">Bản demo chỉ ghi nhận tên tệp, liên kết và ghi chú trong thẻ này. Bài chưa được gửi cho giảng viên.</p>}
      <div className="filters">
        {['file', 'url'].map(key => (
          <button type="button" key={key} aria-pressed={mode === key} onClick={() => setMode(key)}>
            <Icon name={key === 'file' ? 'upload' : 'link'} size={17} />{key === 'file' ? 'Tải tệp lên' : 'Liên kết'}
          </button>
        ))}
      </div>
      <div hidden={mode !== 'file'}>
        <label className={'upload' + (dragging ? ' dragging' : '')}
          onDragOver={event => { event.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={event => { event.preventDefault(); select(event.dataTransfer.files); }}>
          <input type="file" accept=".pdf,.zip" onChange={event => select(event.target.files)} />
          <Icon name={file ? 'file' : 'upload'} size={26} />
          {file ? file.name : task.submitted ? 'Chọn tệp thay thế' : 'Chọn tệp hoặc kéo thả vào đây'}
          <small>PDF hoặc ZIP · Tối đa 10 MB</small>
        </label>
        {fileIssue && <p className="error" role="alert">{fileIssue}</p>}
      </div>
      <label hidden={mode !== 'url'}>Liên kết bài nộp
        <input name="submission_url" type="url" disabled={mode !== 'url'} required placeholder="https://…"
          defaultValue={existing?.submission_url} />
      </label>
      <label>Ghi chú (tùy chọn)<textarea name="note" rows="3" defaultValue={existing?.note} placeholder="Lời nhắn cho giảng viên…" /></label>
    </Form>
  );
}
