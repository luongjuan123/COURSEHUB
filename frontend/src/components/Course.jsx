import { useState } from 'react';
import Icon, { TopicIcon } from './Icon';
import { Empty, SearchBox } from './Shared';
import { formatDate, isClosed, matches, pad, safeUrl, titleOf } from '../course';
import banner from '../assets/cloud-course.webp';

const courseIcons = ['cloud', 'code', 'shield', 'chart'];

export function CourseSwitcher({ courses, activeCourse, instructor, selectCourse }) {
  return (
    <section className="course-switcher" aria-label="Danh sách môn học">
      {courses.map((item, index) => {
        const active = item.id === activeCourse?.id;
        return (
          <button
            key={item.id}
            type="button"
            className={'course-pill' + (active ? ' active' : '')}
            aria-pressed={active}
            onClick={() => selectCourse(item.id)}
          >
            <span className={'tile tone-' + (index % 5)}>
              <Icon name={courseIcons[index % courseIcons.length]} size={21} />
            </span>
            <span className="course-pill-text">
              <span className="kicker">{item.code}</span>
              <strong>{item.title}</strong>
              <small>
                {item.week_count} tuần · {instructor
                  ? `${item.assignment_count} bài tập`
                  : `${item.submitted_count}/${item.assignment_count} đã nộp`}
              </small>
            </span>
          </button>
        );
      })}
    </section>
  );
}

function Hero({ activeCourse, weeks, assignments, materials, current, instructor, open }) {
  const resume = !instructor && current;
  return (
    <section className="hero">
      <img src={banner} fetchPriority="high" alt="" />
      <div className="hero-copy">
        <div className="eyebrow"><Icon name="cap" size={19} />{activeCourse?.category || 'CourseHub'}</div>
        <h1>{activeCourse?.title || 'Điện toán đám mây'}</h1>
        {activeCourse?.description && <p className="hero-desc">{activeCourse.description}</p>}
        <div className="metadata">
          <span><Icon name="calendar" size={17} />{weeks.length} tuần học</span>
          <span><Icon name="task" size={17} />{assignments.length} bài tập</span>
          <span><Icon name="folder" size={17} />{materials.length} tài liệu</span>
        </div>
        {resume ? (
          <button className="primary" onClick={() => open('week', current)}>
            {current === weeks[0] ? 'Bắt đầu học' : 'Tiếp tục học'}<Icon name="arrow" size={18} />
          </button>
        ) : (
          <a className="primary" href="#weeks">{instructor ? 'Quản lý lịch học' : 'Xem lịch học'}<Icon name="arrow" size={18} /></a>
        )}
      </div>
    </section>
  );
}

function WeekRow({ week, current, done, instructor, open }) {
  const active = current === week && !instructor;
  return (
    <button className={'course-row' + (active ? ' active-week' : '')} onClick={() => open('week', week)}>
      <TopicIcon number={week.week_number} />
      <span className="row-text">
        <span className="kicker">Tuần {pad(week.week_number)}</span>
        <strong>{titleOf(week)}</strong>
      </span>
      {!instructor && (done.includes(week.id) ? (
        <span className="badge green"><Icon name="done" size={15} />Hoàn thành</span>
      ) : active ? (
        <span className="badge purple"><i />Đang học</span>
      ) : (
        <span className="badge gray">Sắp tới</span>
      ))}
      <Icon name="next" className="chevron" size={18} />
    </button>
  );
}

function Progress({ weeks, done, assignments }) {
  const completed = weeks.filter(week => done.includes(week.id)).length;
  const submitted = assignments.filter(task => task.submitted).length;
  const percentage = weeks.length ? Math.round(100 * completed / weeks.length) : 0;
  return (
    <section className="panel progress">
      <h2>Tiến độ của bạn</h2>
      <div className="stats">
        <div className="ring" aria-label={'Đã học ' + percentage + '% số tuần'}>
          <svg viewBox="0 0 112 112" aria-hidden="true">
            <defs>
              <linearGradient id="progress" x1="0" y1="0" x2="1" y2="1">
                <stop stopColor="#9775ff" />
                <stop offset="1" stopColor="#5c3af0" />
              </linearGradient>
            </defs>
            <circle cx="56" cy="56" r="49" stroke="#efedfc" />
            {percentage > 0 && <circle cx="56" cy="56" r="49" stroke="url(#progress)" strokeLinecap="round"
              pathLength="100" strokeDasharray={percentage + ' 100'} transform="rotate(-90 56 56)" />}
          </svg>
          <strong>{percentage}%</strong>
        </div>
        <div className="totals">
          <a href="#weeks"><i />Tuần đã học <b>{completed}<span>/{weeks.length}</span></b></a>
          <a href="#tasks/completed"><i />Bài đã nộp <b>{submitted}<span>/{assignments.length}</span></b></a>
          <a href="#tasks/pending"><i />Chưa nộp <b>{assignments.length - submitted}</b></a>
        </div>
      </div>
    </section>
  );
}

export function Deadlines({ upcoming, open }) {
  if (!upcoming.length) return <Empty icon="done">Không có bài tập sắp đến hạn.</Empty>;
  return upcoming.map(task => {
    const due = new Date(task.due_date);
    const urgent = due.getTime() - Date.now() <= 3 * 86400000;
    return (
      <button key={task.id} className={'deadline' + (urgent ? ' urgent' : '')} onClick={() => open('task', task)}>
        <span className="date"><b>{pad(due.getDate())}</b>Thg {due.getMonth() + 1}</span>
        <span className="row-text">
          <strong>{task.title}</strong>
          <small><Icon name="clock" size={14} />{formatDate(due)}</small>
        </span>
        <Icon name="next" size={17} className="chevron" />
      </button>
    );
  });
}

export function Dashboard({ model }) {
  const { weeks, current, instructor, upcoming, open } = model;
  const start = instructor ? 0 : Math.max(0, Math.min(weeks.indexOf(current) - 3, weeks.length - 5));
  return (
    <>
      <Hero {...model} />
      <div className="dashboard">
        <section className="panel roadmap">
          <div className="section-heading">
            <h2>Lộ trình học tập</h2>
            <a className="link" href="#weeks">Xem tất cả <Icon name="arrow" size={16} /></a>
          </div>
          {weeks.slice(start, start + 5).map(w => <WeekRow key={w.id} week={w} {...model} />)}
          {!weeks.length && <Empty>Chưa có tuần học.</Empty>}
        </section>
        <aside>
          {instructor ? (
            <section className="panel shortcuts">
              <h2>Quản lý học phần</h2>
              <button className="primary" disabled={!weeks.length} onClick={() => open('editTask')}>
                <Icon name="plus" />Thêm bài tập
              </button>
              <button className="secondary" disabled={weeks.length >= 10} onClick={() => open('editWeek')}>
                <Icon name="plus" />{weeks.length >= 10 ? 'Đã đủ 10 tuần' : 'Thêm tuần học'}
              </button>
            </section>
          ) : <Progress {...model} />}
          <section className="panel due-panel">
            <div className="section-heading">
              <h2>Sắp đến hạn</h2>
              <a className="link" href={instructor ? '#tasks' : '#tasks/pending'}>Xem tất cả <Icon name="arrow" size={16} /></a>
            </div>
            <Deadlines upcoming={upcoming.slice(0, 2)} open={open} />
          </section>
        </aside>
      </div>
    </>
  );
}

export function TaskRow({ task, weeks, instructor, open }) {
  const closed = isClosed(task);
  const week = weeks.find(item => item.id === task.week_id);
  return (
    <button className="course-row task-row" onClick={() => open('task', task)}>
      <span className={'tile ' + (task.submitted ? 'success' : 'tone-0')}><Icon name={task.submitted ? 'done' : 'task'} size={23} /></span>
      <span className="row-text">
        <strong>{task.title}</strong>
        <small><span>{week && 'Tuần ' + pad(week.week_number) + ' · '}</span>Hạn {formatDate(task.due_date)}</small>
      </span>
      {task.submitted ? <span className="badge green">Đã nộp</span>
        : closed ? <span className="badge red">{task.status === 'CLOSED' ? 'Đã đóng' : 'Quá hạn'}</span>
          : <span className="badge amber">{instructor ? 'Đang mở' : 'Chưa nộp'}</span>}
      <Icon name="next" className="chevron" size={18} />
    </button>
  );
}

export function Material({ week, open }) {
  const url = safeUrl(week.slide_url);
  const body = (
    <>
      <span className="tile tone-1"><Icon name="file" size={22} /></span>
      <span className="row-text">
        <span className="kicker">Tuần {pad(week.week_number)} · {url ? 'Slide' : 'Bài đọc'}</span>
        <strong>{titleOf(week)}</strong>
      </span>
      <Icon name={url ? 'external' : 'next'} className="chevron" size={18} />
    </>
  );
  return url ? <a className="course-row" href={url} target="_blank" rel="noopener noreferrer">{body}</a>
    : <button className="course-row" onClick={() => open('lesson', week)}>{body}</button>;
}

export function Catalog({ page, filter, model }) {
  const { activeCourse, instructor, weeks, assignments, materials, open } = model;
  const [query, setQuery] = useState('');
  const tasks = page === 'tasks';
  const docs = page === 'materials';
  const filters = [
    ['all', 'Tất cả', assignments],
    ['pending', 'Chưa nộp', assignments.filter(task => !task.submitted)],
    ['completed', 'Đã nộp', assignments.filter(task => task.submitted)],
  ];
  const list = tasks ? filters.find(([key]) => key === filter)[2] : docs ? materials : weeks;
  const results = list.filter(item => {
    const week = tasks ? weeks.find(w => w.id === item.week_id) : item;
    return matches('Tuần ' + pad(week?.week_number) + ' Tuần ' + week?.week_number
      + ' ' + item.title + ' ' + (item.description || ''), query);
  });
  return (
    <section className="catalog">
      <div className="section-heading">
        <div>
          <div className="eyebrow"><Icon name="cap" size={18} />{activeCourse?.title || 'CourseHub'}</div>
          <h1>{tasks ? 'Bài tập' : docs ? 'Tài liệu học tập' : 'Lịch học'}</h1>
        </div>
        {instructor && !docs && (
          <button className="primary" disabled={tasks ? !weeks.length : weeks.length === 10}
            onClick={() => open(tasks ? 'editTask' : 'editWeek')}>
            <Icon name="plus" size={18} />{tasks ? 'Thêm bài tập' : weeks.length === 10 ? 'Đã đủ 10 tuần' : 'Thêm tuần học'}
          </button>
        )}
      </div>
      <div className="panel">
        <div className="catalog-tools">
          {tasks && !instructor ? (
            <div className="filters">
              {filters.map(([key, label, items]) => (
                <a key={key} href={'#tasks/' + key} aria-current={filter === key ? 'page' : undefined}>
                  {label} <span>{items.length}</span>
                </a>
              ))}
            </div>
          ) : <h2>{list.length} {tasks ? 'bài tập' : docs ? 'tài liệu' : 'tuần học'}</h2>}
          <SearchBox placeholder={'Tìm ' + (tasks ? 'bài tập' : docs ? 'tài liệu' : 'chủ đề') + '…'} query={query} setQuery={setQuery} />
        </div>
        {results.map(item => tasks ? <TaskRow key={item.id} task={item} {...model} />
          : docs ? <Material key={item.id} week={item} open={open} />
            : <WeekRow key={item.id} week={item} {...model} />)}
        {!results.length && <Empty>{query ? 'Không tìm thấy kết quả phù hợp.' : 'Chưa có nội dung trong mục này.'}</Empty>}
      </div>
    </section>
  );
}

export function Finder({ model }) {
  const [query, setQuery] = useState('');
  const { weeks, assignments } = model;
  const topics = weeks.filter(w => matches('Tuần ' + pad(w.week_number) + ' Tuần ' + w.week_number + ' ' + w.title, query));
  const labs = assignments.filter(task => matches(task.title, query));
  return (
    <>
      <SearchBox focus placeholder="Tìm tuần học hoặc bài tập…" query={query} setQuery={setQuery} />
      {topics.length > 0 && <h3>Tuần học</h3>}
      {topics.map(w => <WeekRow key={w.id} week={w} {...model} />)}
      {labs.length > 0 && <h3>Bài tập</h3>}
      {labs.map(task => <TaskRow key={task.id} task={task} {...model} />)}
      {!labs.length && !topics.length && <Empty icon="search">Không tìm thấy kết quả phù hợp.</Empty>}
    </>
  );
}
