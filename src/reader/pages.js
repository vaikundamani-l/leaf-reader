import { $, btn, el, icon } from '../shared/dom.js';
import { safe, toast } from '../shared/feedback.js';
import { comicPages } from '../shared/media.js';
import { loadPdf, normalize, pageMatches, markResults } from './pdf.js';

export function createPages({ book, clock, router, store, active }) {
  const pdf = book.format === 'pdf';
  const root = el('div', undefined, 'page-reader');
  const toolbar = el('div', undefined, 'page-tools');
  const stage = el('div', undefined, 'page-stage');
  const controls = el('div', undefined, 'page-controls');
  const previous = btn('Previous', () => turn(-1));
  const next = btn('Next', () => turn(1));
  const number = btn('', jumpDialog, 'page-number');
  const zoomLabel = btn('Fit', () => zoomTo(1));
  const minus = btn('−', () => zoomTo(zoom - .25));
  const plus = btn('+', () => zoomTo(zoom + .25));
  minus.setAttribute('aria-label', 'Zoom out');
  plus.setAttribute('aria-label', 'Zoom in');
  zoomLabel.setAttribute('aria-label', 'Fit page');
  const bookmark = btn('', toggleMark);
  bookmark.setAttribute('aria-label', 'Bookmark page');
  bookmark.append(icon('bookmark'));
  const marks = btn('Saved', jumpDialog);
  marks.setAttribute('aria-label', 'Page bookmarks');
  const extra = btn(pdf ? 'Search' : 'Manga', pdf ? searchDialog : manga);
  let loading, documentPdf, archive, task, observer, objectUrl, frame, touch;
  let page = 1, count = 0, zoom = 1, generation = 0, searchId = 0, query = '';
  let hitPage;
  const rtl = () => !pdf && book.manga === true;
  const redraw = safe(draw);
  function zoomTo(value) {
    zoom = Math.min(4, Math.max(1, value));
    redraw();
  }
  function toggleMark() {
    book.pageMarks = book.pageMarks.includes(page) ? book.pageMarks.filter(n => n !== page) :
      [...book.pageMarks, page].sort((a, b) => a - b);
    labels();
    store.save();
  }
  function manga() {
    book.manga = !rtl();
    labels();
    store.save();
    toast(book.manga ? 'Right to left · Swipe right for the next page' : 'Left to right');
  }
  function labels() {
    bookmark.setAttribute('aria-pressed', String(book.pageMarks.includes(page)));
    marks.textContent = 'Saved ' + book.pageMarks.length;
    if (!pdf) extra.setAttribute('aria-pressed', String(rtl()));
    controls.classList.toggle('manga', rtl());
    number.textContent = page + ' / ' + count;
    number.setAttribute('aria-label', 'Page ' + page + ' of ' + count + '. Jump to page');
    previous.disabled = page === 1;
    next.disabled = page === count;
    $('#reader-progress').value = book.progress;
  }
  function turn(delta) {
    if (page + delta > 0 && page + delta <= count) go(page + delta);
  }
  function go(n) {
    if (!active() || !count) return;
    page = Math.max(1, Math.min(n, count));
    book.page = page;
    book.opened = Date.now();
    book.progress = 100 * page / count;
    book.chapter = 'Page ' + page + ' of ' + count;
    labels();
    clock.noteActivity();
    store.save();
    stage.scrollTo(0, 0);
    redraw();
  }
  function releaseSurface() {
    const canvas = stage.querySelector('canvas');
    if (canvas) canvas.width = 0;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  }
  async function draw() {
    if (!active() || !count || !stage.clientWidth) return;
    const id = ++generation;
    const valid = () => active() && generation === id;
    task?.cancel();
    task = null;
    minus.disabled = zoom === 1;
    plus.disabled = zoom === 4;
    zoomLabel.textContent = zoom === 1 ? 'Fit' : Math.round(zoom * 100) + '%';
    const width = Math.max(1, stage.clientWidth - 20);
    const height = Math.max(1, stage.clientHeight - 20);
    let node, url, sheet, render;
    try {
      if (pdf) {
        sheet = await documentPdf.getPage(page);
        if (!valid()) return;
        const base = sheet.getViewport({ scale: 1 });
        const fit = Math.min(width / base.width, height / base.height) * zoom;
        // During a zoom both the current and replacement bitmap are live.
        const budget = navigator.deviceMemory <= 4 ? 4000000 : 10000000;
        const ratio = Math.min(devicePixelRatio || 1, 2,
          Math.sqrt(budget / (base.width * base.height)) / fit,
          8192 / (Math.max(base.width, base.height) * fit));
        const viewport = sheet.getViewport({ scale: fit * ratio });
        node = el('canvas');
        node.width = Math.max(1, Math.floor(viewport.width));
        node.height = Math.max(1, Math.floor(viewport.height));
        node.style.width = base.width * fit + 'px';
        node.style.height = base.height * fit + 'px';
        const ctx = node.getContext('2d');
        render = sheet.render({ canvasContext: ctx, viewport });
        task = render;
        await render.promise;
        if (!valid()) return;
        if (hitPage === page && query) {
          const result = await pageMatches(sheet, query);
          if (valid() && result) markResults(ctx, viewport, result.items);
        }
      } else {
        const entry = archive[page - 1];
        const bytes = await entry.async('uint8array');
        if (!valid()) return;
        const mime = 'image/' + entry.name.split('.').pop().toLowerCase().replace('jpg', 'jpeg');
        url = URL.createObjectURL(new Blob([bytes], { type: mime }));
        node = el('img');
        node.src = url;
        node.alt = entry.name;
        node.draggable = false;
        await node.decode();
        if (!valid()) return;
        const fit = Math.min(width / node.naturalWidth, height / node.naturalHeight) * zoom;
        node.style.width = node.naturalWidth * fit + 'px';
        node.style.height = node.naturalHeight * fit + 'px';
      }
      if (!valid()) return;
      node.setAttribute('aria-label', book.chapter);
      releaseSurface();
      stage.replaceChildren(node);
      objectUrl = url;
    } catch (error) {
      if (valid() && error.name !== 'RenderingCancelledException') {
        releaseSurface();
        stage.replaceChildren(el('p', 'Could not display page ' + page + '. Try another page.'));
      }
    } finally {
      if (render && task === render) task = null;
      if (sheet && node && node.parentNode !== stage) node.width = 0;
      if (url && url !== objectUrl) URL.revokeObjectURL(url);
      sheet?.cleanup();
    }
  }
  function jumpDialog() {
    const body = router.dialog('Pages and bookmarks');
    body.className = 'stack';
    const form = el('form', undefined, 'page-find');
    const input = el('input');
    input.type = 'number';
    input.min = 1;
    input.max = count;
    input.value = page;
    input.required = true;
    input.setAttribute('aria-label', 'Page number');
    function choose(n) { $('#dialog').close(); go(n); }
    form.onsubmit = event => { event.preventDefault(); choose(input.valueAsNumber); };
    form.append(input, btn('Go', undefined, 'primary'));
    body.append(form, el('small', book.pageMarks.length ? 'Bookmarks' : 'Bookmark a page to find it here.'));
    for (const n of book.pageMarks) body.append(btn('Page ' + n, () => choose(n)));
    input.select();
  }
  function searchDialog() {
    const body = router.dialog('Search PDF');
    body.className = 'stack';
    const form = el('form', undefined, 'page-find');
    const input = el('input');
    input.type = 'search';
    input.value = query;
    input.placeholder = 'Find text';
    input.setAttribute('aria-label', 'Search PDF text');
    const status = el('small');
    status.setAttribute('role', 'status');
    const list = el('div', undefined, 'stack');
    const batchSize = 50;
    const starts = [1];
    const stop = btn('Stop search', () => {
      searchId++;
      stop.hidden = true;
      status.textContent = 'Search stopped · ' + list.childElementCount + ' matching pages';
      input.focus();
    });
    const back = btn('Previous results', () => {
      starts.pop();
      scan();
    });
    const more = btn('Next results', () => {
      starts.push(nextPage);
      scan();
    });
    let nextPage;
    function clear() {
      searchId++;
      list.replaceChildren();
      status.textContent = '';
      stop.hidden = back.hidden = more.hidden = true;
    }
    clear();
    form.append(input, btn('Find', undefined, 'primary'));
    body.append(form, status, stop, back, more, list);
    input.focus();
    input.oninput = clear;
    $('#dialog').addEventListener('close', clear, { once: true });

    // Keep one batch of excerpts. Revisit an earlier batch by its page offset.
    async function scan() {
      clear();
      const token = searchId;
      const current = () => token === searchId && active() && form.isConnected && $('#dialog').open;
      const start = starts.at(-1);
      stop.hidden = false;
      stop.focus({ preventScroll: true });
      try {
        for (let n = start; n <= count && current(); n++) {
          if ((n - start) % 10 === 0) status.textContent = 'Searching page ' + n + ' of ' + count;
          const sheet = await documentPdf.getPage(n);
          let result;
          try {
            if (!current()) return;
            result = await pageMatches(sheet, query);
          } finally {
            if (n !== page) sheet.cleanup();
          }
          if (!current()) return;
          if (result) list.append(btn('Page ' + n + ' · ' + result.excerpt, () => {
            hitPage = n;
            $('#dialog').close();
            go(n);
          }));
          if (list.childElementCount === batchSize && n < count) {
            nextPage = n + 1;
            more.hidden = false;
            break;
          }
          if (n % 10 === 0) await new Promise(resolve => setTimeout(resolve, 0));
        }
        if (!current()) return;
        const found = list.childElementCount;
        status.textContent = found ? 'Matching pages · ' + found + (more.hidden ? '' : ' · Search continues on page ' + nextPage) :
          start === 1 ? 'No matches. Scans may have no searchable text.' : 'No more matches.';
      } catch {
        if (current()) status.textContent = 'Could not finish searching. Try again.';
      } finally {
        if (current()) {
          back.hidden = starts.length === 1;
          if (document.activeElement === stop) (list.firstElementChild || input).focus({ preventScroll: true });
          stop.hidden = true;
        }
      }
    }
    form.onsubmit = event => {
      event.preventDefault();
      starts.length = 1;
      query = normalize(input.value).trim();
      if (hitPage) {
        hitPage = null;
        redraw();
      }
      if (query) scan();
      else clear();
    };
  }

  async function start(data) {
    if (pdf) {
      loading = await loadPdf(data);
      if (!active()) return loading.destroy();
      documentPdf = await loading.promise;
      count = documentPdf.numPages;
    } else {
      archive = await comicPages(data);
      count = archive.length;
    }
    if (!active()) return;
    book.pageMarks ||= [];
    book.pageCount = count;
    toolbar.append(minus, zoomLabel, plus, extra, bookmark, marks);
    controls.append(previous, number, next);
    root.append(toolbar, stage, controls);
    $('#viewer').append(root);
    const resetDrag = () => {
      touch = null;
      stage.style.removeProperty('--drag-offset');
    };
    stage.addEventListener('touchstart', event => {
      resetDrag();
      touch = zoom === 1 && event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    stage.addEventListener('touchmove', event => {
      if (!touch || store.prefs.swipes === 'off' || event.touches.length !== 1) return;
      const dx = event.touches[0].clientX - touch.clientX;
      if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(event.touches[0].clientY - touch.clientY)) {
        stage.style.removeProperty('--drag-offset');
        return;
      }
      const limit = stage.clientWidth * .22;
      stage.style.setProperty('--drag-offset', Math.max(-limit, Math.min(limit, dx * .42)) + 'px');
    }, { passive: true });
    stage.addEventListener('touchcancel', resetDrag);
    stage.addEventListener('touchend', event => {
      const start = touch;
      resetDrag();
      if (!start || event.touches.length || store.prefs.swipes === 'off') return;
      const end = event.changedTouches[0];
      const dx = end.clientX - start.clientX;
      if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(end.clientY - start.clientY) * 1.5)
        turn((dx < 0) !== rtl() ? 1 : -1);
    }, { passive: true });
    observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(redraw);
    });
    observer.observe(stage);
    go(Number.isInteger(book.page) ? book.page : 1);
  }

  function key(event) {
    if (!count) return;
    const delta = { ArrowLeft: rtl() ? 1 : -1, ArrowRight: rtl() ? -1 : 1, PageDown: 1, PageUp: -1, ' ': 1 };
    if (Object.hasOwn(delta, event.key)) turn(delta[event.key]);
    else if (event.key === 'b') toggleMark();
    else if (event.key === 'g') jumpDialog();
    else if (pdf && event.key === 's') searchDialog();
    else return;
    event.preventDefault();
  }
  function destroy() {
    generation++;
    searchId++;
    observer?.disconnect();
    cancelAnimationFrame(frame);
    task?.cancel();
    loading?.destroy().catch(() => {});
    releaseSurface();
    archive = null;
  }
  return { start, key, destroy, get reading() { return !!count; } };
}
