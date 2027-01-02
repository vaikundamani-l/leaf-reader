// Local calendar dates avoid UTC offsets and fixed-length days at DST boundaries.
const pad = n => String(n).padStart(2, '0');
export function dayKey(date = new Date()) {
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}

export function readingHistory(sessions, now = new Date()) {
  const days = new Map();
  const perBook = new Map();
  const today = dayKey(now);
  let total = 0;
  for (const { day, seconds, bookId } of sessions) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today || !Number.isFinite(seconds) || seconds <= 0) continue;
    // Reject impossible dates before the calendar normalizes them into another month.
    if (!days.has(day) && dayKey(new Date(day + 'T12:00:00')) !== day) continue;
    days.set(day, (days.get(day) || 0) + seconds);
    perBook.set(bookId, (perBook.get(bookId) || 0) + seconds);
    total += seconds;
  }
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const previous = () => cursor.setDate(cursor.getDate() - 1);
  if (!(days.get(today) >= 60)) previous();
  let streak = 0;
  while (days.get(dayKey(cursor)) >= 60) {
    streak++;
    previous();
  }
  return { total, streak, today: days.get(today) || 0, days, perBook };
}

export function periods(days, period, now = new Date()) {
  const keyFor = date => {
    if (period === 'weekly') date.setDate(date.getDate() - date.getDay());
    return dayKey(date).slice(0, period === 'monthly' ? 7 : 10);
  };
  const count = { daily: 14, weekly: 8, monthly: 6 }[period];
  const buckets = new Map();
  for (let i = count - 1; i >= 0; i--) {
    const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
    if (period === 'monthly') cursor.setMonth(cursor.getMonth() - i, 1);
    else cursor.setDate(cursor.getDate() - i * (period === 'weekly' ? 7 : 1));
    buckets.set(keyFor(cursor), 0);
  }
  for (const [day, seconds] of days) {
    const key = keyFor(new Date(day + 'T12:00:00'));
    if (buckets.has(key)) buckets.set(key, buckets.get(key) + seconds);
  }
  return [...buckets];
}

export function duration(seconds) {
  const m = Math.floor(seconds / 60);
  if (m < 1) return seconds ? '<1 min' : '0 min';
  return m < 60 ? m + ' min' : Math.floor(m / 60) + 'h ' + (m % 60) + 'm';
}
