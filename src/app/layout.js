import { $ } from '../shared/dom.js';

export function renderLayout({ app, store, library, insights, savedPage, settingsPage }) {
  document.querySelectorAll('[data-view]').forEach(b => {
    b.classList.toggle('active', b.dataset.view === app.view);
    if (b.dataset.view === app.view) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  $('#mobile-more').classList.toggle('active', !['library', 'reading', 'annotations'].includes(app.view));
  $('#breadcrumb').textContent = new Date().toLocaleDateString('en', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  insights.updateGoal();
  const countEl = $('#count');
  if (countEl) countEl.textContent = store.books.length;
  const c = $('#content');
  if (!c) return;
  c.replaceChildren();
  if (['library', 'reading', 'favorites', 'completed'].includes(app.view)) library.renderLibrary(c);
  else if (app.view === 'collections') library.collectionsPage(c);
  else if (app.view === 'settings') settingsPage(c);
  else if (app.view === 'statistics') insights.stats(c);
  else savedPage(c);
}
