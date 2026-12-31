import { getActiveChapter, getFlatToc, getTocWithPages } from './chapters.js';
import { $, btn, el, field } from '../shared/dom.js';
import { safe } from '../shared/feedback.js';

export function createPosition({ notes, router, session, store }) {
  async function updateReaderStatus(loc) {
    if (!session.current || !session.book) return;
    const statusBook = session.book;
    const statusCurrent = session.current;
    let chapterName = '';
    try {
      const nav = await statusBook.loaded.navigation;
      const activeChapter = getActiveChapter(statusBook, nav, loc);
      if (activeChapter?.label) chapterName = activeChapter.label.trim();
    } catch {}
    if (session.book !== statusBook || session.current !== statusCurrent) return;
    session.current.chapter = chapterName;
    $('#reader-progress').value = session.current.progress || 0;
    notes.updateBookmark();
    const hasLocs = session.book.leafLocationsReady;
    let pageInfo = '';
    if (hasLocs && loc?.start?.cfi) {
      const curLoc = session.book.locations.locationFromCfi(loc.start.cfi);
      const total = session.book.locations.length();
      if (curLoc >= 0) pageInfo = `p. ${curLoc + 1}/${total} · `;
    }
    const readerTitle = $('#reader-title');
    if (readerTitle) {
      readerTitle.textContent = chapterName
        ? `${session.current.title} — ${chapterName}`
        : session.current.title;
      readerTitle.title = readerTitle.textContent;
    }
    const pos = $('#position');
    if (pos) {
      const displayed = loc?.start?.displayed;
      const section = 'Section ' + ((loc?.start?.index || 0) + 1);
      const progress = hasLocs
        ? pageInfo + Math.round(session.current.progress || 0) + '%'
        : displayed?.total > 1
          ? section + ' · ' + displayed.page + '/' + displayed.total
          : section + ' of ' + session.book.spine.length;
      const label = (chapterName ? chapterName + ' · ' : '') + progress;
      pos.title = label;
      pos.setAttribute('aria-label', label + '. Jump to page or percentage');
      pos.replaceChildren(
        el('span', chapterName ? chapterName + ' · ' : '', 'position-title'),
        el('span', progress)
      );
    }
  }

  function jumpPageDialog() {
    if (!session.book || !session.rendition) return;
    const jumpBook = session.book;
    const jumpRendition = session.rendition;
    const d = router.dialog('Go to page');
    d.className = 'stack';

    const form = el('form', undefined, 'stack');
    form.id = 'jump-page-form';
    const mode = el('select');
    const pageMode = el('option', 'Page');
    pageMode.value = 'page';
    const percentMode = el('option', 'Percentage');
    percentMode.value = 'percent';
    mode.append(pageMode, percentMode);
    field(form, 'Jump by', mode);

    const input = el('input');
    input.type = 'number';
    input.inputMode = 'numeric';
    input.required = true;
    field(form, 'Destination', input);

    const timeline = el('input');
    timeline.type = 'range';
    timeline.id = 'reading-timeline';
    timeline.setAttribute('aria-label', 'Preview reading destination');
    const preview = el('output');
    preview.setAttribute('for', timeline.id);
    const row = el('div', undefined, 'timeline-preview');
    row.append(el('span', 'Start'), preview, el('span', 'End'));
    form.append(timeline, row);
    function syncTimeline() {
      timeline.min = input.min;
      timeline.max = input.max;
      timeline.value = input.value;
      const label = mode.value === 'percent' ? timeline.value + '%'
        : (pageCount() ? 'Page ' : 'Section ') + timeline.value + ' of ' + input.max;
      preview.textContent = label;
      timeline.setAttribute('aria-valuetext', label);
    }
    input.oninput = syncTimeline;
    timeline.oninput = () => {
      input.value = timeline.value;
      syncTimeline();
    };

    const hint = el('p', undefined, 'muted');
    hint.setAttribute('role', 'status');
    form.append(hint);

    const pageCount = () => (jumpBook.leafLocationsReady ? jumpBook.locations.length() : 0);
    function updateLimits() {
      const total = pageCount();
      percentMode.disabled = !total;
      pageMode.textContent = total ? 'Page' : 'Section';
      const isPercent = mode.value === 'percent';
      input.min = isPercent ? '0' : '1';
      input.max = String(isPercent ? 100 : total || jumpBook.spine.length);
      hint.textContent = total
        ? isPercent
          ? 'Enter a percentage from 0 to 100.'
          : `Enter a page from 1 to ${total}.`
        : 'Pages are being indexed. You can jump to a section in the meantime.';
    }
    function fillCurrent() {
      updateLimits();
      const loc = jumpRendition.currentLocation();
      const total = pageCount();
      const page = total && loc?.start?.cfi ? jumpBook.locations.locationFromCfi(loc.start.cfi) : -1;
      input.value = String(
        mode.value === 'percent'
          ? Math.round(session.current.progress || 0)
          : total
            ? Math.max(1, page + 1)
            : (loc?.start?.index ?? 0) + 1
      );
      syncTimeline();
    }
    mode.onchange = fillCurrent;
    form.addEventListener('leaf:locations-ready', fillCurrent);
    fillCurrent();

    async function jump(destination, byPercent = false) {
      if (session.book !== jumpBook || session.rendition !== jumpRendition) return;
      const total = pageCount();
      const target = byPercent
        ? total
          ? jumpBook.locations.cfiFromPercentage(destination / 100)
          : null
        : total
          ? jumpBook.locations.cfiFromLocation(destination - 1)
          : jumpBook.spine.get(destination - 1)?.href;
      if (!target) throw Error('This reading position is unavailable.');
      await router.jumpReading(target);
    }

    form.onsubmit = safe(async e => {
      e.preventDefault();
      await jump(input.valueAsNumber, mode.value === 'percent');
    });

    const quickRow = el('div', undefined, 'swatches');
    const quickJump = (label, fraction) => {
      const button = btn(
        label,
        safe(() => {
          const total = pageCount() || jumpBook.spine.length;
          return jump(Math.round((total - 1) * fraction) + 1);
        })
      );
      button.type = 'button';
      return button;
    };
    quickRow.append(quickJump('Start', 0), quickJump('Middle', 0.5), quickJump('End', 1));
    const submit = btn('Go →', undefined, 'primary');
    submit.type = 'submit';
    form.append(quickRow, submit);
    d.append(form);
    input.focus();
    input.select();
  }

  const tocBtn = $('#toc');
  if (tocBtn) {
    tocBtn.onclick = async () => {
      const d = router.dialog('Chapters & bookmarks');
      d.className = 'stack';
      const jump = btn('Go to page or percentage', jumpPageDialog);
      d.append(jump);
      const tocBook = session.book;
      if (!tocBook) return;
      const nav = await tocBook.loaded.navigation;
      if (session.book !== tocBook || !$('#dialog')?.open || !jump.isConnected) return;
      const listContainer = el('div', undefined, 'toc-list');
      const indexStatus = el('p', 'Preparing chapter page ranges…', 'muted');
      indexStatus.setAttribute('role', 'status');
      const entries = getFlatToc(nav?.toc);
      const rows = entries.map(item => {
        const itemBtn = el('button', undefined, 'chapter-item');
        const main = el('div', undefined, 'chapter-main');
        if (item.depth > 0) main.style.paddingLeft = item.depth * 18 + 'px';
        const badge = el('span', '● Current', 'chapter-badge');
        badge.setAttribute('aria-label', 'Current chapter');
        main.append(el('span', item.label, 'chapter-label'), badge);
        const pages = el('span', undefined, 'chapter-pages');
        itemBtn.append(main, pages);
        itemBtn.onclick = safe(() => router.jumpReading(item.href));
        listContainer.append(itemBtn);
        return { itemBtn, badge, pages };
      });
      function updateToc() {
        const ready = tocBook.leafLocationsReady && Boolean(tocBook.leafChapterPositions);
        indexStatus.hidden = ready || !entries.length;
        const chapters = ready ? getTocWithPages(tocBook, nav) : entries;
        const activeChapter = getActiveChapter(tocBook, nav, session.rendition?.currentLocation());
        chapters.forEach((item, i) => {
          const { itemBtn, badge, pages } = rows[i];
          const isCurrent = item.href === activeChapter?.href;
          itemBtn.classList.toggle('active', isCurrent);
          if (isCurrent) itemBtn.setAttribute('aria-current', 'true');
          else itemBtn.removeAttribute('aria-current');
          badge.hidden = !isCurrent;
          pages.textContent = item.pageRange || '';
          pages.hidden = !item.pageRange;
        });
      }
      listContainer.addEventListener('leaf:locations-ready', updateToc);
      updateToc();
      d.append(indexStatus, listContainer);
      d.append(el('h3', 'Your bookmarks'));
      const bms = store.annotations.filter(a => a.bookId === session.current.id && a.type === 'bookmark');
      if (!bms.length) {
        d.append(el('p', 'No bookmarks saved yet. Use the bookmark button while reading.', 'muted'));
      } else {
        bms.forEach(a =>
          d.append(
            btn(
              a.text,
              safe(() => router.jumpReading(a.cfi))
            )
          )
        );
      }
      setTimeout(() => {
        const activeEl = listContainer.querySelector('.chapter-item.active');
        activeEl?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 60);
    };
  }
  return { jumpPageDialog, updateReaderStatus };
}
