import { uid } from '../shared/id.js';
import { $, btn, el } from '../shared/dom.js';
import { safe } from '../shared/feedback.js';

export function createRouter({
  app,
  clock,
  closeReader,
  openBook,
  render,
  resetFilters,
  selectCollection,
  session,
  store,
}) {
  const historyKey = 'leafReader';
  let dismissingDialog, shownDialogRoute, dialogOpener;
  // A private location is only resolvable during this unlocked session.
  const resolveRoute = route => route?.privateToken
    ? session.privateRoutes.get(route.privateToken) || { view: 'library', depth: 0 }
    : route;
  const currentRoute = () => resolveRoute(history.state?.[historyKey]);
  const shelfRoute = () => ({ view: app.view, depth: 0 });
  function writeRoute(route, replace = false) {
    if (session.private && route.bookId) {
      // Position updates replace the same entry, so they only need one
      // in-memory route. Distinct Back destinations still get fresh tokens.
      const token = history.state?.[historyKey]?.privateToken;
      const privateToken = replace && session.privateRoutes.has(token) ? token : uid();
      session.privateRoutes.set(privateToken, route);
      route = { depth: route.depth, privateToken };
    }
    history[replace ? 'replaceState' : 'pushState']({ ...history.state, [historyKey]: route }, '');
    $('#reader-back').hidden = route.depth < 2;
  }

  function showShelf(nextView, selectedCollection = '') {
    const current = currentRoute();
    const fromDialog = Boolean(current?.dialog);
    if (app.view === nextView && !fromDialog && !current?.collection && !selectedCollection) return;
    if (app.view !== nextView || current?.collection) resetFilters();

    if (selectedCollection) selectCollection(selectedCollection);

    app.view = nextView;
    window.scrollTo(0, 0);
    const route = shelfRoute();
    if (selectedCollection) route.collection = selectedCollection;
    writeRoute(route, fromDialog);
    $('#dialog')?.close();
    render();
  }

  // Collection names only belong to ordinary shelf routes. Private reader
  // routes continue to use temporary tokens.
  function rememberCollection(name) {
    const route = currentRoute();
    if (!route || route.dialog || route.bookId) return;
    selectCollection(name);
    const next = { ...route };
    if (name) next.collection = name;
    else delete next.collection;
    writeRoute(next, true);
  }

  // A group ceases to exist when its last book is reassigned or made private.
  function clearMissingCollection(route) {
    if (!route.collection || store.books.some(book => book.collection === route.collection)) return false;
    resetFilters();
    rememberCollection('');
    return true;
  }

  async function enterReader(entry, target = entry.cfi, linked = false) {
    const focused = document.activeElement;
    session.returnFocus = null;
    if (focused?.closest('.hero')) session.returnFocus = '.hero .primary';
    if (focused?.matches('.resume')) session.returnFocus = '.resume';
    if (focused?.closest('[data-book-id]')) {
      const targetClass = focused.matches('.open-tile') ? '.open-tile' : '.book-open';
      session.returnFocus = '[data-book-id="' + CSS.escape(entry.id) + '"] ' + targetClass;
    }
    const depth = linked ? (currentRoute()?.depth || 0) + 1 : 1;
    const route = { view: app.view, bookId: entry.id, cfi: target, depth };
    writeRoute(route, Boolean(currentRoute()?.dialog));
    $('#dialog')?.close();
    await openBook(entry, target);
    if (!session.current && currentRoute()?.bookId === entry.id) history.back();
  }

  async function jumpReading(target) {
    const route = currentRoute();
    const reader = session.rendition;
    if (!reader || !target || route?.bookId !== session.current?.id) return;
    writeRoute(
      { view: app.view, bookId: session.current.id, cfi: target, depth: route.depth + 1 },
      Boolean(route.dialog)
    );
    $('#dialog')?.close();
    await reader.display(target);
  }

  async function restoreRoute(route) {
    if (!route) route = { view: 'library', depth: 0 };
    $('#dialog')?.close();
    if (route.dialog) {
      // Forward navigation restores the reading or shelf location beneath a dismissed dialog.
      route = { ...route, dialog: false };
      writeRoute(route, true);
    }
    $('#reader-back').hidden = route.depth < 2;
    if (app.view !== route.view) resetFilters();
    app.view = route.view;
    if (!route.bookId && !clearMissingCollection(route)) selectCollection(route.collection || '');
    const entry = route.bookId && (session.private?.data.books || store.books).find(book => book.id === route.bookId);
    if (!entry) {
      if (session.current) closeReader();
      else render();
      if (route.bookId) writeRoute(shelfRoute(), true);
    } else if (session.current?.id !== entry.id) {
      await openBook(entry, route.cfi);
    } else if (route.cfi && session.current.cfi !== route.cfi) {
      await session.rendition?.display(route.cfi);
    }
  }

  window.addEventListener(
    'popstate',
    safe(event => {
      const route = resolveRoute(event.state?.[historyKey]);
      const closing = dismissingDialog || ($('#dialog').open && shownDialogRoute);
      dismissingDialog = null;
      if (
        closing &&
        route &&
        !route.dialog &&
        closing.view === route.view &&
        closing.bookId === route.bookId &&
        closing.depth === route.depth
      ) {
        $('#dialog').close();
        if (!route.bookId && clearMissingCollection(route)) render();
        if (session.current?.id === route.bookId && session.current?.cfi)
          writeRoute({ ...route, cfi: session.current.cfi }, true);
        return;
      }
      return restoreRoute(route);
    })
  );
  $('#dialog').addEventListener('close', () => {
    if (!$('#dialog').open) {
      // WebKit can leave focus on the body when a collapsed tools menu
      // launched the dialog. Never displace focus chosen by the next view.
      if (document.activeElement === document.body && dialogOpener?.isConnected) {
        dialogOpener.focus({ preventScroll: true });
      }
      dialogOpener = null;
    }
    if (!$('#dialog').open && currentRoute()?.dialog && !dismissingDialog) {
      dismissingDialog = currentRoute();
      history.back();
    }
  });
  $('#reader-back').onclick = () => history.back();

  function dialog(title) {
    const titleEl = $('#dialog-title');
    const bodyEl = $('#dialog-body');
    if (titleEl) titleEl.textContent = title;
    if (bodyEl) bodyEl.replaceChildren();
    const d = $('#dialog');
    if (d && !d.open) {
      const route = currentRoute() || shelfRoute();
      if (!route.dialog) writeRoute({ ...route, dialog: true });
      shownDialogRoute = currentRoute();
      dialogOpener = document.activeElement;
      d.showModal();
    }
    sizeMobileDialog();
    if (session.current) {
      clock.pauseReading();
    }
    return bodyEl;
  }

  function sizeMobileDialog() {
    const viewport = window.visualViewport;
    const modal = $('#dialog');
    if (!viewport || !modal?.open) return;
    modal.style.setProperty(
      '--dialog-bottom',
      Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px'
    );
    modal.style.setProperty('--dialog-viewport-height', viewport.height + 'px');
  }
  window.visualViewport?.addEventListener('resize', sizeMobileDialog);
  window.visualViewport?.addEventListener('scroll', sizeMobileDialog);

  const dismissBtn = $('#dismiss');
  if (dismissBtn) dismissBtn.onclick = () => $('#dialog')?.close();

  function promptDialog(title, label, defaultValue, onConfirm) {
    const d = dialog(title);
    d.className = 'stack';
    const form = el('form');
    form.className = 'stack';
    form.onsubmit = e => {
      e.preventDefault();
      const val = input.value.trim();
      $('#dialog')?.close();
      onConfirm(val);
    };
    const caption = el('label', label);
    const input = el('input');
    input.id = caption.htmlFor = 'dialog-prompt';
    form.append(caption);
    input.value = defaultValue || '';
    input.required = true;
    form.append(input, btn('Save', undefined, 'primary'));
    d.append(form);
    setTimeout(() => {
      input.focus();
      input.select();
    }, 50);
  }

  document.querySelectorAll('[data-view]').forEach(b => (b.onclick = () => showShelf(b.dataset.view)));
  const brand = $('.brand');
  if (brand) brand.onclick = event => {
    event.preventDefault();
    showShelf('library');
  };

  const mobileMoreBtn = $('#mobile-more');
  if (mobileMoreBtn) {
    mobileMoreBtn.onclick = () => {
      const d = dialog('More in Leaf Reader');
      d.className = 'stack';
      for (const [v, t] of [
        ['favorites', 'Favorites'],
        ['completed', 'Completed'],
        ['collections', 'Collections'],
        ['vocabulary', 'Vocabulary'],
        ['statistics', 'Reading insights'],
        ['settings', 'Settings & backup'],
      ]) {
        d.append(btn(t, () => showShelf(v)));
      }
    };
  }
  return {
    dialog,
    promptDialog,
    enterReader,
    jumpReading,
    showShelf,
    rememberCollection,
    currentRoute,
    writeRoute,
    sizeMobileDialog,
    restoreRoute,
    shelfRoute,
  };
}
