export const pad = (value) => String(value).padStart(2, '0');
export const titleOf = (week) => week.title.replace(/^Tuần\s+\d+\s*:\s*/i, '');
export const isClosed = (task, now = Date.now()) =>
  task.status === 'CLOSED' || !(Date.parse(task.due_date) > now);

export function localDateTime(value) {
  const date = new Date(value);
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
    + 'T' + pad(date.getHours()) + ':' + pad(date.getMinutes());
}

export function formatDate(value) {
  const [date, time] = localDateTime(value).split('T');
  return date.split('-').reverse().join('/') + ' · ' + time;
}

export function safeUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function fileError(file) {
  if (!file) return 'Hãy chọn một tệp để nộp.';
  if (!/\.(pdf|zip)$/i.test(file.name)) return 'Chỉ chấp nhận tệp PDF hoặc ZIP.';
  if (!file.size) return 'Tệp trống. Hãy chọn tệp khác.';
  if (file.size > 10 * 1024 * 1024) return 'Tệp vượt quá giới hạn 10 MB.';
  return '';
}

export function matches(value, query) {
  const normalize = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
  return normalize(value).includes(normalize(query.trim()));
}

export function readStored(storage, key, fallback) {
  try {
    return JSON.parse(storage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
