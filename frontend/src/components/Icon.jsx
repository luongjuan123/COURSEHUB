const paths = {
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  book: 'M12 6Q7 3 2 4.5v15Q7 18 12 21q5-3 10-1.5v-15Q17 3 12 6v15',
  task: 'M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2H9ZM8 14l2.6 2.6L16 11',
  folder: 'M2 6a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2ZM2 10h20',
  bell: 'M18 8a6 6 0 1 0-12 0c0 7-3 7-3 10h18c0-3-3-3-3-10M10 21q2 2 4 0',
  search: 'M18.5 10.5a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM16.5 16.5l5 5',
  down: 'm6 9 6 6 6-6',
  next: 'm9 6 6 6-6 6',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  cap: 'M2 9l10-5 10 5-10 5zM6 11v5q6 5 12 0v-5M22 9v7',
  calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M7 3v4m10-4v4M3 10h18',
  cloud: 'M7 19a5 5 0 1 1 .3-10 6.5 6.5 0 0 1 12.5 2A4.1 4.1 0 0 1 18 19Z',
  code: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  database: 'M4 6a8 3.5 0 0 1 16 0A8 3.5 0 0 1 4 6v12a8 3.5 0 0 0 16 0V6M4 12a8 3.5 0 0 0 16 0',
  box: 'm12 2 9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5',
  server: 'M3 4h18v6H3zM3 14h18v6H3zM7 7h.3M7 17h.3',
  shield: 'm12 2 9 4q0 12-9 16Q3 18 3 6ZM8 12l3 3 5-6',
  chart: 'M3 3v18h18M7 16v-4m5 4V6m5 10V9',
  layers: 'm12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
  check: 'M5 12l4 4L19 6',
  done: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7.5 12l3 3 6-6',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M5 12h14M12 5v14',
  upload: 'M12 16V3M6 9l6-6 6 6M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4',
  file: 'M5 2h9l5 5v15H5ZM14 2v6h5M9 13h6m-6 4h4',
  link: 'm10 13 4-4m-5 0-4 4a4.2 4.2 0 0 0 6 6l3-3m1-1 4-4a4.2 4.2 0 0 0-6-6l-3 3',
  external: 'M13 4h7v7M10 14 20 4M10 5H4v15h15v-6',
  edit: 'M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1ZM14 6l4 4',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7',
  login: 'M14 3h6v18h-6M3 12h12m-5-5 5 5-5 5',
  switch: 'M3 7h18l-4-4M21 17H3l4 4',
  eye: 'M2 12q10-16 20 0-10 16-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  hide: 'M3 3l18 18M9 5q7-3 13 7l-3 4M5 7l-3 5q6 10 13 7',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5M12 7v.2',
};

export default function Icon({ name, size = 20, ...props }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d={paths[name]} />
    </svg>
  );
}

const topics = ['cloud', 'code', 'database', 'box', 'server', 'shield', 'chart', 'layers', 'clock', 'cap'];

export function TopicIcon({ number }) {
  return (
    <span className={'tile tone-' + ((number - 1) % 5)}>
      <Icon name={topics[number - 1] || 'book'} size={24} />
    </span>
  );
}
