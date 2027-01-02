import { finishTurn } from './paper.js';
import { createPageTurn, swipeDirection } from './turns.js';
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
  realBook,
  router,
  session,
  speech,
  store,
  styles,
  tools,
  web,
}) {
  const closeReaderBtn = $('#close-reader');
  if (closeReaderBtn)
    closeReaderBtn.onclick = () => {
      const depth = router.currentRoute()?.depth;
      if (depth) history.go(-depth);
      else closeReader();
    };
  const pages = createPageTurn(session, store.prefs, clock);
  const turn = safe(pages.turn);
  // The viewer and its chapter frames share one active finger. Cancel
  // both the gesture and the painting so a late touchend cannot restart it.
  let start;
  function cancelGesture() {
    start = null;
    pages.cancel();
  }
  window.addEventListener('resize', cancelGesture);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelGesture();
  });
  $('#previous').onclick = () => turn(-1);
  $('#next').onclick = () => turn(1);

  function quiet(enabled) {
    if (realBook.enabled() && enabled) {
      realBook.showControls(false);
      return;
    }
    $('#reader').classList.toggle('quiet', enabled);
    $('#leave-quiet').hidden = !enabled;
    tools.expandTools(false);
    if (session.current) (enabled ? $('#leave-quiet') : $('#appearance')).focus({preventScroll:true});
  }
  $('#quiet').onclick = () => quiet(true);
  $('#leave-quiet').onclick = () => quiet(false);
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
    if (e.key === ' ' && e.target.closest?.('button, a, summary, audio')) return;
    if (session.media) return session.media.key(e);
    if (!session.rendition) return;
    if (e.key === 'ArrowRight' || (e.key === ' ' && !e.shiftKey) || e.key === 'PageDown') {
      e.preventDefault();
      turn(1);
    }
    if (e.key === 'ArrowLeft' || (e.key === ' ' && e.shiftKey) || e.key === 'PageUp') {
      e.preventDefault();
      turn(-1);
    }
    if (realBook.enabled() && !$('#reader').classList.contains('show-controls') &&
        (e.key === 'Tab' || e.key === 'Escape')) {
      realBook.showControls(true);
      if (e.key === 'Tab') {
        e.preventDefault();
        $(e.shiftKey ? '#next' : '#close-reader').focus();
      }
    }
    if (!e.repeat && e.key.toLowerCase() === 'q') quiet($('#leave-quiet').hidden);
    if (e.key === 'Escape') {
      if ($('#reader-more').getAttribute('aria-expanded') === 'true') $('#reader-more').focus();
      if (!$('#leave-quiet').hidden) quiet(false);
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

  function bindPageGestures(surface, active, win) {
    const interactive = target => target !== surface && isInteractiveSwipeTarget(target);
    const selected = () => win.getSelection()?.toString();
    const options = () => ({ flow: realBook.flow(), swipes: store.prefs.swipes });
    const rtl = () => session.book?.package?.metadata?.direction === 'rtl';

    function tapPage(clientX) {
      // An EPUB iframe spans all the columns of the chapter, even offscreen.
      // Only the central area of the visible spread toggles the toolbar.
      const rect = $('#viewer').getBoundingClientRect();
      const left = win.frameElement?.getBoundingClientRect().left || 0;
      const x = (left + clientX - rect.left) / rect.width;
      if (x >= .22 && x <= .78) {
        realBook.showControls(!$('#reader').classList.contains('show-controls'));
      }
    }
    surface.addEventListener('click', event => {
      if (surface === $('#book-spine') || !realBook.enabled() || !active() || event.defaultPrevented ||
          isInteractiveSwipeTarget(event.target) || selected()) return;
      tapPage(event.clientX);
    });

    surface.addEventListener('touchstart', e => {
      if (pages.busy()) return;
      cancelGesture();
      if (!active() || e.touches.length !== 1 || interactive(e.target) || selected()) return;
      finishTurn();
      const touch = e.touches[0];
      // Screen coordinates are stable when the sheet under the finger moves.
      const frame = win.frameElement?.getBoundingClientRect();
      const bounds = $('#viewer .reader-mount')?.getBoundingClientRect();
      if (!bounds) return;
      start = {
        surface, id: touch.identifier, x: touch.screenX, y: touch.screenY, time: e.timeStamp,
        gripX: touch.clientX + (frame?.left || 0) - bounds.left,
        gripY: touch.clientY + (frame?.top || 0) - bounds.top,
      };
    }, { passive: true });
    surface.addEventListener('touchcancel', () => {
      if (start) cancelGesture();
    }, { passive: true });
    surface.addEventListener('touchmove', e => {
      if (start?.surface !== surface) return;
      const touch = e.touches[0];
      if (e.touches.length !== 1 || touch.identifier !== start.id || !active() || selected()) return cancelGesture();
      const dx = touch.screenX - start.x, dy = touch.screenY - start.y;
      const distance = Math.max(Math.abs(dx), Math.abs(dy));
      if (distance >= 8) start.moved = true;
      pages.drag(swipeDirection(dx, dy, options(), rtl(), 12), distance, {
        x: start.gripX, y: start.gripY, dy, elapsed: e.timeStamp - start.time,
        vertical: Math.abs(dy) > Math.abs(dx),
      });
    }, { passive: true });
    surface.addEventListener('touchend', e => {
      if (start?.surface !== surface) return;
      const origin = start;
      start = null;
      if (e.touches.length || !active() || selected()) return pages.cancel();
      const touch = Array.from(e.changedTouches).find(t => t.identifier === origin.id);
      if (!touch || interactive(e.target)) return pages.cancel();
      const dx = touch.screenX - origin.x, dy = touch.screenY - origin.y;
      const direction = swipeDirection(dx, dy, options(), rtl());
      if (direction) {
        if (e.cancelable) e.preventDefault();
        turn(direction, true);
        return;
      }
      pages.cancel(true);
      // Suppress the duplicate click on touch, but preserve long-press selection.
      if (realBook.enabled() && e.cancelable && !origin.moved &&
          Math.hypot(dx, dy) < 8 && e.timeStamp - origin.time < 350) {
        e.preventDefault();
        tapPage(touch.clientX);
      }
    }, { passive: false });
  }

  // A swipe may start on the visible page block outside the EPUB frame.
  bindPageGestures($('#viewer'), realBook.enabled, window);
  // Handle a finger starting in the gutter like one on a page, including
  // a direct touchend after a swipe when the browser suppresses a click.
  bindPageGestures($('#book-spine'), realBook.enabled, window);

  function bindContent(contents, openedBook, active) {
    const doc = contents.document;
    const frame = contents.window.frameElement;
    if (frame) frame.title = 'Book content';
    doc.querySelectorAll('script,iframe,object,embed,form').forEach(n => n.remove());
    const section = openedBook.spine.get(
      contents.sectionIndex !== undefined ? contents.sectionIndex : contents.cfiBase || contents.section?.href
    );
    if (section) {
      installBookLinks(doc, section, openedBook, session.rendition, {
        followLink: web.followLink,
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
    bindPageGestures(doc, active, contents.window);

    doc.addEventListener('selectionchange', () => {
      if (!contents.window.getSelection().toString()) $('#selection').hidden = true;
    });
  }
  return { setSelectionExpanded, bindContent, quiet, cancelGesture };
}
