import Icon, { TopicIcon } from './Icon';
import { Material, TaskRow } from './Course';
import { formatDate, isClosed, safeUrl, titleOf } from '../course';

function Manage({ onEdit, onRemove, submission = false }) {
  return (
    <div className="actions">
      <button className="secondary destructive" onClick={onRemove}><Icon name="trash" size={17} />Xóa</button>
      <button className="primary" onClick={onEdit}><Icon name="edit" size={17} />{submission ? 'Sửa bài nộp' : 'Chỉnh sửa'}</button>
    </div>
  );
}

export function WeekDetails({ week, model, toggle }) {
  const { done, assignments, instructor, open } = model;
  const tasks = assignments.filter(task => task.week_id === week.id);
  const checked = done.includes(week.id);
  return (
    <>
      <div className="detail-title"><TopicIcon number={week.week_number} /><h3>{titleOf(week)}</h3></div>
      {week.description && <p className="description">{week.description}</p>}
      {(week.lesson || safeUrl(week.slide_url)) && (
        <>
          <h3>Tài liệu</h3>
          <Material week={week} open={open} />
        </>
      )}
      {tasks.length > 0 && <h3>Bài tập</h3>}
      {tasks.map(task => <TaskRow key={task.id} task={task} {...model} />)}
      {instructor ? (
        <Manage onEdit={() => open('editWeek', week)} onRemove={() => open('deleteWeek', week)} />
      ) : (
        <>
          <div className="actions">
            <button className={checked ? 'secondary' : 'primary'} onClick={() => toggle(week.id)}>
              <Icon name="done" size={18} />{checked ? 'Bỏ đánh dấu hoàn thành' : 'Đánh dấu hoàn thành'}
            </button>
          </div>
          <small className="hint">{model.demo ? 'Tiến độ demo chỉ lưu trong thẻ này.' : 'Tiến độ tuần học được lưu trên trình duyệt này.'}</small>
        </>
      )}
    </>
  );
}

export function TaskDetails({ task, model }) {
  const { open, instructor } = model;
  const closed = isClosed(task);
  const work = task.submission;
  const url = safeUrl(work?.submission_url);
  return (
    <>
      <h3 className="task-title">{task.title}</h3>
      <div className={'due-time' + (closed ? ' late' : '')}>
        <Icon name="clock" size={16} />Hạn nộp {formatDate(task.due_date)}
      </div>
      <p className="description">{task.description}</p>
      {instructor ? (
        <Manage onEdit={() => open('editTask', task)} onRemove={() => open('deleteTask', task)} />
      ) : (
        <>
          {task.submitted && (
            <div className="receipt">
              <strong><Icon name="done" size={18} />{model.demo ? 'Đã nộp · Demo' : 'Đã nộp'}</strong>
              {work?.submitted_at && <small>{formatDate(work.submitted_at)}</small>}
              {work?.file_key && <div>{work.file_key.split('/').pop()}</div>}
              {url && <a className="link" href={url} target="_blank" rel="noopener noreferrer">{url}<Icon name="external" size={15} /></a>}
              {work?.note && <p className="description">{work.note}</p>}
            </div>
          )}
          {closed ? <p className="notice">Bài tập đã đóng. Bạn không thể thay đổi bài nộp.</p>
            : !task.submitted ? (
              <div className="actions">
                <button className="primary" onClick={() => open('submit', task)}><Icon name="upload" size={17} />Nộp bài</button>
              </div>
            ) : work?.id ? (
              <Manage submission onEdit={() => open('submit', task)} onRemove={() => open('deleteSubmission', task)} />
            ) : <p className="notice">Máy chủ chưa cung cấp mã bài nộp để chỉnh sửa hoặc xóa.</p>}
        </>
      )}
    </>
  );
}
