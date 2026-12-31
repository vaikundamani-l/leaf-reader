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
  for (const {day, seconds, bookId} of sessions) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today || !Number.isFinite(seconds) || seconds <= 0) continue;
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
  return {total, streak, today: days.get(today) || 0, days, perBook};
}

export function periods(days, period, now = new Date()) {
  const keyFor = date => {
    if (period === 'weekly') date.setDate(date.getDate() - date.getDay());
    return dayKey(date).slice(0, period === 'monthly' ? 7 : 10);
  };
  const count = {daily: 14, weekly: 8, monthly: 6}[period];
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

export function languageOf(book) {
  const code = String(book.language || '').toLowerCase().split(/[-_]/)[0];
  if (['ta', 'tam', 'tamil'].includes(code)) return 'ta';
  if (['en', 'eng', 'english'].includes(code)) return 'en';
  if (!code && book.demo) return /[\u0b80-\u0bff]/.test(book.title) ? 'ta' : 'en';
  return code || 'unknown';
}

const terms = query => query.normalize().toLowerCase().trim().split(/\s+/).filter(Boolean);
export function searchFor(query) {
  const words = terms(query);
  return fields => {
    if (!words.length) return true;
    const text = fields.join(' ').normalize().toLowerCase();
    return words.every(word => text.includes(word));
  };
}

// Book objects are edited in place. Reuse normalized text until a searchable field changes.
const index = new WeakMap();
function searchText(book) {
  const {title, author, category, collection} = book;
  const cached = index.get(book);
  if (cached && cached.title === title && cached.author === author &&
      cached.category === category && cached.collection === collection) return cached.text;
  const text = [title, author, category, collection].join(' ').normalize().toLowerCase();
  index.set(book, {title, author, category, collection, text});
  return text;
}

export function shelfBooks(books, state, downloads) {
  const {category, collection, view, filter, language, status, query, sort} = state;
  const words = terms(query);
  const matches = b => {
    if (!words.length) return true;
    const text = searchText(b);
    return words.every(word => text.includes(word));
  };
  return books.filter(b =>
    (!category || b.category === category) &&
    (!collection || b.collection === collection) &&
    (!language || languageOf(b) === language) &&
    (view !== 'favorites' || b.favorite) &&
    (view !== 'completed' || b.completed) &&
    (view !== 'reading' || (b.opened && !b.completed)) &&
    (filter !== 'later' || b.later) &&
    (filter !== 'offline' || !b.demo || downloads.has(b.id)) &&
    (filter !== 'own' || !b.demo) &&
    (filter !== 'demo' || b.demo) &&
    (status !== 'unread' || (!b.opened && !b.completed)) &&
    (status !== 'started' || (b.opened && !b.completed)) &&
    (status !== 'finished' || b.completed) &&
    matches(b)
  ).sort((a, b) => {
    if (sort === 'title' || sort === 'author') return (a[sort] || '').localeCompare(b[sort] || '');
    const field = sort === 'recent' ? 'added' : sort;
    return (b[field] || 0) - (a[field] || 0);
  });
}

// Preserve user text as plain Markdown content, including multiline notes.
export function markdown(items, titleFor, words) {
  const escape = value => String(value ?? '').replace(/[&<>]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;'}[c]))
    .replace(/([\\`*_{}[\]()#+.!|~-])/g, '\\$1');
  const heading = value => escape(value).replace(/[\r\n]+/g, ' ');
  const quote = value => '> ' + escape(value).replace(/\r\n?|\n/g, '\n> ');
  return '# Leaf Reader — ' + (words ? 'Vocabulary' : 'Reading notes') + '\n\n' + items.map(a =>
    '## ' + heading(words ? a.word : titleFor(a)) + '\n\n' +
    heading(words ? titleFor(a) : a.type) + '\n\n' +
    quote(words ? a.definition : a.text) + (a.note ? '\n\n' + quote(a.note) : '')
  ).join('\n\n') + '\n';
}
