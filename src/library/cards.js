import { audioFormat, formatLabel } from '../shared/media.js';
import { btn, el, icon, iconButton } from '../shared/dom.js';

const jackets = ['demo-garden', 'demo-walden', 'demo-pride', 'demo-alice', 'demo-room', 'demo-siddhartha'];

function cover(b) {
  const c = el('div', undefined, 'cover');
  c.setAttribute('aria-hidden', 'true');
  const jacket = b.demo ? jackets.indexOf(b.id) : -1;
  if (b.cover && typeof b.cover === 'string' && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(b.cover)) {
    const img = el('img');
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = '';
    img.src = b.cover;
    c.append(img);
  } else if (jacket >= 0) {
    c.classList.add('illustrated');
    c.style.backgroundPosition = (jacket % 3) * 50 + '% ' + Math.floor(jacket / 3) * 100 + '%';
  } else {
    c.style.backgroundColor = b.color || '#cbd2bd';
    c.style.color = b.ink || '#344c3a';
    c.append(
      el('span', b.title, 'cover-title'),
      el('span', b.symbol || '❧', 'cover-symbol'),
      el('span', b.author || 'Unknown author', 'cover-author')
    );
  }
  if (b.later) c.append(el('span', 'Later', 'ribbon'));
  return c;
}

// Keep a reader's place first, then their queue. No automatic rotation.
export function featuredBooks(books) {
  const available = books.filter(b => !b.completed);
  const rank = b => (b.opened ? 0 : b.later ? 1 : 2);
  return available.sort((a, b) => rank(a) - rank(b) || (b.opened || 0) - (a.opened || 0));
}

export function spotlight(books, open) {
  const picks = featuredBooks(books);
  if (!picks.length) return null;
  const hero = el('section', undefined, 'hero');
  hero.setAttribute('aria-label', 'Featured books');
  const info = el('div', undefined, 'feature-info');
  info.setAttribute('aria-live', 'polite');
  info.setAttribute('aria-atomic', 'true');
  hero.append(info);
  let index = 0;
  function show(delta) {
    index = (index + delta + picks.length) % picks.length;
    const b = picks[index];
    const listening = audioFormat(b.format);
    const label = b.opened ? (listening ? 'Continue listening' : 'Continue reading') : b.later ? 'Read later' : 'From your shelf';
    const eyebrow = el('p', label, 'eyebrow');
    eyebrow.prepend(icon('book'));
    const title = el('h2', b.title);
    title.title = b.title;
    info.replaceChildren(eyebrow, title, el('p', b.author, 'feature-author'));
    if (b.opened) {
      const bar = el('progress');
      bar.max = 100;
      bar.value = b.progress || 0;
      bar.setAttribute('aria-label', 'Book progress');
      const status = el('div', undefined, 'feature-status');
      const detail = [Math.round(bar.value) + (listening ? '% played' : '% read'), b.chapter].filter(Boolean).join(' · ');
      status.append(bar, el('span', detail));
      status.title = detail;
      info.append(status);
    }
    const action = btn(listening ? (b.opened ? 'Resume listening' : 'Start listening')
      : b.opened ? 'Resume reading' : 'Start reading', () => open(b), 'primary');
    action.append(icon('arrow'));
    info.append(action);
  }
  if (picks.length > 1) {
    const controls = el('div', undefined, 'feature-controls');
    controls.append(
      iconButton('prev', 'Previous featured book', () => show(-1)),
      iconButton('next', 'Next featured book', () => show(1))
    );
    hero.append(controls);
  }
  show(0);
  return hero;
}

export function bookCard(b, { openBook, options, toggleFavorite, offline }) {
  const card = el('article', undefined, 'book');
  card.dataset.bookId = b.id;
  const open = btn('', () => openBook(b), 'book-open');
  open.setAttribute('aria-label', 'Open ' + b.title + ' by ' + b.author);
  const details = el('div');
  details.append(el('h3', b.title || 'Untitled book'), el('p', b.author || 'Unknown author'));
  open.append(cover(b), details);
  const meta = el('div', undefined, 'book-meta');
  const state = b.completed
    ? 'Finished'
    : b.opened
      ? Math.round(b.progress || 0) + (audioFormat(b.format) ? '% played' : '% read')
      : offline
        ? 'Offline'
        : 'EPUB';
  const fav = iconButton('heart', 'Add favorite', () => toggleFavorite(b, update));
  function update() {
    fav.title = b.favorite ? 'Remove favorite' : 'Add favorite';
    fav.setAttribute('aria-label', fav.title);
    fav.setAttribute('aria-pressed', String(!!b.favorite));
  }
  update();
  meta.append(
    el('span', b.demo ? state : formatLabel(b) + ' · ' + state),
    fav,
    iconButton('more', 'Book options', () => options(b))
  );
  card.append(open, meta);
  return card;
}
