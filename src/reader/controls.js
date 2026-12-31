import { installBookLinks, isInteractiveSwipeTarget } from './navigation.js';
import { showBookSearch } from './search.js';
import { $ } from '../shared/dom.js';
import { safe, toast } from '../shared/feedback.js';

export function bindReaderControls({
  clock,
  closeReader,
  lookup,
  notes,
  position,
  router,
  session,
  speech,
  store,
  styles,
  tools,
}) {
  const closeReaderBtn = $('#close-reader');
  if (closeReaderBtn)
    closeReaderBtn.onclick = () => {
      const depth = router.currentRoute()?.depth;
      if (depth) history.go(-depth);
      else closeReader();
    };
  const prevBtn = $('#previous');
  if (prevBtn)
    prevBtn.onclick = () => {
      clock.noteActivity();
      session.rendition?.prev();
    };
  const nextBtn = $('#next');
  if (nextBtn)
    nextBtn.onclick = () => {
      clock.noteActivity();
      session.rendition?.next();
    };
  const focusBtn = $('#focus');
  if (focusBtn) {
    focusBtn.hidden = !document.fullscreenEnabled;
    focusBtn.setAttribute('aria-pressed', 'false');
    focusBtn.onclick = safe(() =>
      document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
    );
    document.addEventListener('fullscreenchange', () => {
      focusBtn.setAttribute('aria-pressed', String(Boolean(document.fullscreenElement)));
      router.sizeMobileDialog();
    });
  }

  const posEl = $('#position');
  if (posEl) {
    posEl.onclick = () => position.jumpPageDialog();
    posEl.tabIndex = 0;
    posEl.setAttribute('role', 'button');
    posEl.setAttribute('aria-label', 'Jump to page number or percentage');
    posEl.onkeydown = e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        posEl.click();
      }
    };
  }

  const selectionMore = $('#selection-more');
  function setSelectionExpanded(expanded) {
    $('#selection').classList.toggle('expanded', expanded);
    selectionMore.setAttribute('aria-expanded', String(expanded));
    selectionMore.textContent = expanded ? 'Less' : 'More';
  }
  selectionMore.onclick = () => setSelectionExpanded(selectionMore.getAttribute('aria-expanded') !== 'true');

  document.querySelectorAll('[data-selection]').forEach(
    b =>
      (b.onclick = safe(async () => {
        const action = b.dataset.selection;
        if (action === 'bookmark') await notes.addAnnotation('bookmark');
        if (action === 'share') {
          if (navigator.share) {
            await navigator.share({
              title: session.current?.title || 'Leaf Reader',
              text: session.selected.text,
            });
          } else {
            await navigator.clipboard.writeText(session.selected.text);
            toast('Passage copied for sharing.');
          }
        }
        if (action === 'search') {
          const text = session.selected.text;
          $('#search-book')?.click();
          const searchInput = $('#dialog-body input');
          if (searchInput) {
            searchInput.value = text.slice(0, searchInput.maxLength);
            searchInput.form?.requestSubmit();
          }
        }
        if (action === 'copy') {
          await navigator.clipboard.writeText(session.selected.text);
          toast('Copied to clipboard.');
        }
        if (action === 'highlight') await notes.addAnnotation('highlight');
        if (action === 'note') await notes.addAnnotation('note');
        if (action === 'translate') lookup.translate();
        if (action === 'dictionary') lookup.dictionary();
        if (action === 'speak') speech.openTTSDialog(session.selected.text);
      }))
  );

  $('#search-book').onclick = () => {
    const opened = session.book;
    if (!opened || !session.rendition) return;
    showBookSearch(
      router.dialog('Search this book'),
      opened,
      session.rendition.currentLocation()?.start?.index,
      safe(router.jumpReading),
      () => session.book === opened && $('#dialog').open
    );
  };

  function keys(e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable || $('#dialog')?.open)
      return;
    if (!session.current) {
      if (e.key === '/' && $('.tools input, .saved-tools input')) {
        e.preventDefault();
        $('.tools input, .saved-tools input').focus();
      }
      return;
    }
    if (e.key === ' ' && e.target.closest?.('button, a, summary')) return;
    if (e.key === 'ArrowRight' || (e.key === ' ' && !e.shiftKey) || e.key === 'PageDown') {
      e.preventDefault();
      session.rendition?.next();
    }
    if (e.key === 'ArrowLeft' || (e.key === ' ' && e.shiftKey) || e.key === 'PageUp') {
      e.preventDefault();
      session.rendition?.prev();
    }
    if (e.key === 'Escape') {
      tools.expandTools(false);
      $('#selection').hidden = true;
    }
    if (e.key.toLowerCase() === 't') $('#toc')?.click();
    if (e.key.toLowerCase() === 's') {
      $('#search-book')?.click();
      e.preventDefault();
    }
    if (e.key.toLowerCase() === 'b') $('#bookmark')?.click();
    if (e.key.toLowerCase() === 'f') $('#focus')?.click();
    if (e.key.toLowerCase() === 'g') {
      e.preventDefault();
      position.jumpPageDialog();
    }
    if (e.key.toLowerCase() === 'l') {
      e.preventDefault();
      speech.openTTSDialog(session.selected?.text || null);
    }
    clock.noteActivity();
  }

  document.addEventListener('keydown', keys);
  document.addEventListener('pointerdown', () => {
    clock.noteActivity();
  });

  function bindContent(contents, openedBook, active) {
    const doc = contents.document;
    doc.querySelectorAll('script,iframe,object,embed,form').forEach(n => n.remove());
    const section = openedBook.spine.get(
      contents.sectionIndex !== undefined ? contents.sectionIndex : contents.cfiBase || contents.section?.href
    );
    if (section) {
      installBookLinks(doc, section, openedBook, session.rendition, {
        confirmExternal: msg => confirm(msg || 'Open this external website?'),
        openExternal: href => window.open(href, '_blank', 'noopener,noreferrer'),
        showError: msg => toast(msg),
        navigate: router.jumpReading,
      });
    }

    doc.addEventListener('keydown', keys);
    doc.addEventListener('pointerdown', () => {
      tools.expandTools(false);
      clock.noteActivity();
    });

    styles.updateReadingGestures(contents);
    let touchStart;
    doc.addEventListener(
      'touchstart',
      e => {
        const touch = e.touches.length === 1 ? e.touches[0] : null;
        touchStart = touch &&
          !isInteractiveSwipeTarget(e.target) && { id: touch.identifier, x: touch.clientX, y: touch.clientY };
      },
      { passive: true }
    );
    doc.addEventListener(
      'touchcancel',
      () => {
        touchStart = null;
      },
      { passive: true }
    );
    doc.addEventListener(
      'touchend',
      e => {
        const start = touchStart;
        touchStart = null;
        if (!start || e.touches.length || !active() || contents.window.getSelection()?.toString()) return;
        if (isInteractiveSwipeTarget(e.target)) return;
        const touch = Array.from(e.changedTouches).find(t => t.identifier === start.id);
        if (!touch) return;
        const dx = touch.clientX - start.x;
        const dy = touch.clientY - start.y;
        const horizontal = Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5;
        const vertical =
          store.prefs.flow === 'paginated' && Math.abs(dy) >= 48 && Math.abs(dy) > Math.abs(dx) * 1.5;
        if (!horizontal && !vertical) return;
        if (e.cancelable) e.preventDefault();
        clock.noteActivity();
        const rtl = openedBook.package?.metadata?.direction === 'rtl';
        const forward = horizontal ? (rtl ? dx > 0 : dx < 0) : dy < 0;
        if (forward) session.rendition?.next();
        else session.rendition?.prev();
      },
      { passive: false }
    );

    doc.addEventListener('selectionchange', () => {
      if (!contents.window.getSelection().toString()) $('#selection').hidden = true;
    });
  }
  return { setSelectionExpanded, bindContent };
}
