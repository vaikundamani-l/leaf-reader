import { audioFormat, fixedFormat } from '../shared/media.js';
import { deferIllustrations, disposeEpub } from './epub.js';
import { loadReader } from '../shared/formats.js';
import { sanitizeDocument } from './content.js';
import { displayWithResumeRecovery, prepareBookChapters, restoreBookLocations } from './navigation.js';
import { $, el } from '../shared/dom.js';
import { toast } from '../shared/feedback.js';
import { bookBytes } from '../storage/books.js';

export function createReader({
  clock,
  controls,
  notes,
  position,
  onClose,
  realBook,
  render,
  router,
  session,
  speech,
  store,
  styles,
  tools,
}) {
  let readerRequest = 0;

  function disposeReader() {
    controls?.cancelGesture?.();
    if (session.media) {
      session.media.destroy();
      session.media = null;
      $('#reader').classList.remove('media-reader');
    }
    const oldRendition = session.rendition;
    const oldBook = session.book;
    const pending = session.firstDisplay;
    session.rendition = null;
    session.book = null;
    session.firstDisplay = null;
    $('#viewer').replaceChildren();
    const dispose = () => {
      try {
        oldRendition?.destroy();
      } catch {}
      try {
        disposeEpub(oldBook);
      } catch {}
    };
    if (pending) pending.then(dispose, dispose);
    else dispose();
  }

  async function openBook(b, startAt = b.cfi) {
    const request = ++readerRequest;
    const active = () => request === readerRequest;
    try {
      if (session.current) {
        clock.pauseReading();
        speech.stopTTS();
        realBook?.dispose();
      }
      session.current = b;
      $('#reader').hidden = false;
      $('#main').inert = true;
      if ($('.sidebar')) $('.sidebar').inert = true;
      $('#reader').focus?.({ preventScroll: true });
      document.body.style.overflow = 'hidden';
      session.selected = null;
      $('#reader-title').textContent = b.title;
      $('#reader-progress').value = b.progress || 0;
      $('#position').textContent = 'Opening book…';
      const loader = $('#reader-loading');
      if (loader) {
        loader.hidden = false;
        const lt = $('#reader-loading-text');
        if (lt) lt.textContent = 'Opening ' + (b.title || 'book') + '…';
      }
      disposeReader();
      const media = audioFormat(b.format) || fixedFormat(b.format);
      if (!media) realBook?.apply();

      const local = !b.demo || store.downloads.has(b.id);
      const [data, renderer] = await Promise.all([
        store.readPrivate ? store.readPrivate(b) : store.reopen.take(b, local) ?? bookBytes(b, store.downloads),
        media ? import('./media.js') : loadReader(),
      ]);
      if (!active()) return;
      if (!data) throw Error('Book data is missing. Please import it again.');

      if (media) {
        $('#reader').classList.add('media-reader');
        session.media = renderer.createMedia({ book: b, clock, tools, store, router, active });
        await session.media.start(data);
        if (!active()) return;
        loader.hidden = true;
        clock.noteActivity();
        clock.syncReading();
        return;
      }
      const ePub = renderer;
      const openedBook = ePub(data);
      deferIllustrations(openedBook);
      session.book = openedBook;
      // If closed during unpacking, let outstanding asset URLs settle before disposal.
      session.firstDisplay = openedBook.opened;
      await openedBook.ready;
      if (!active()) return;

      openedBook.spine.hooks.content.register(sanitizeDocument);

      const mount = el('div', undefined, 'reader-mount');
      $('#viewer').append(mount);
      session.rendition = openedBook.renderTo(mount, {
        width: '100%',
        height: '100%',
        flow: realBook.flow(),
        spread: realBook.spread(),
        minSpreadWidth: realBook.minSpreadWidth(),
        allowScriptedContent: false,
      });

      session.rendition.hooks.content.register(contents => controls.bindContent(contents, openedBook, active));

      session.rendition.on('selected', (cfi, contents) => {
        if (!active()) return;
        if ($('#selection').hidden || session.selected?.cfi !== cfi) controls.setSelectionExpanded(false);
        session.selected = { cfi, text: contents.window.getSelection().toString() };
        $('#selection').hidden = !session.selected.text;
      });

      function relocated(loc) {
        if (!active() || !loc?.start?.cfi) return;
        b.cfi = loc.start.cfi;
        const route = router.currentRoute();
        if (route?.bookId === b.id && !route.dialog && route.cfi !== b.cfi)
          router.writeRoute({ ...route, cfi: b.cfi }, true);
        session.selected = null;
        $('#selection').hidden = true;
        b.opened = Date.now();
        if (openedBook.leafLocationsReady) {
          const pct = openedBook.locations.percentageFromCfi(b.cfi);
          if (typeof pct === 'number' && !isNaN(pct)) {
            b.progress = Math.max(0, Math.min(100, pct * 100));
          }
        } else if (b.progress === undefined || b.progress === null) {
          b.progress = Math.max(
            0,
            Math.min(100, (loc.start.index / Math.max(1, openedBook.spine.length - 1)) * 100)
          );
        }
        if (realBook.enabled()) realBook.updateBinding();
        position.updateReaderStatus(loc);
        store.save();
      }
      session.rendition.on('relocated', relocated);

      session.rendition.on('rendered', (section, view) => {
        if (!active()) return;
        const loader = $('#reader-loading');
        if (loader) loader.hidden = true;
        for (const a of store.annotations.filter(a => a.bookId === b.id && a.type !== 'bookmark')) {
          notes.paint(a);
        }
      });

      styles.applyAppearance();
      const cfiCompare = new ePub.CFI();
      const restoredLocations = restoreBookLocations(openedBook, b.locations, (a, z) =>
        cfiCompare.compare(a, z)
      );
      openedBook.leafLocationsReady = restoredLocations;
      if (!restoredLocations) {
        openedBook.locations._locations = [];
        openedBook.locations.total = 0;
        b.locations = null;
      }

      const openingRendition = session.rendition;
      session.firstDisplay = displayWithResumeRecovery(
        target => realBook.enabled() && target
          ? realBook.displayAt(openingRendition, target)
          : openingRendition.display(target),
        startAt,
        active
      );
      const recovered = await session.firstDisplay;
      if (!active()) return;
      session.firstDisplay = null;
      // A first display can resolve without a relocated event on a narrow
      // viewport. Keep an anchor for bookmarks and immediate mode changes.
      if (!b.cfi) relocated(openingRendition.currentLocation());
      if (!document.hidden && !session.private) store.reopen.remember(b, data, local);
      if (recovered) toast('Saved reading position unavailable. Opened from the beginning.');

      if (loader) loader.hidden = true;

      for (const a of store.annotations.filter(a => a.bookId === b.id && a.type !== 'bookmark')) {
        notes.paint(a);
      }

      (async () => {
        try {
          const nav = await openedBook.loaded.navigation;
          if (!active()) return;
          await prepareBookChapters(openedBook, nav, active);
          if (active()) position.updateReaderStatus(session.rendition?.currentLocation());
        } catch {}
        if (!active()) return;
        if (!restoredLocations) {
          // Give the first page a paint before indexing the rest of the spine.
          await new Promise(resolve => {
            if (window.requestIdleCallback) window.requestIdleCallback(resolve, { timeout: 350 });
            else setTimeout(resolve, 32);
          });
          if (!active()) return;
          // The epub.js queue already yields to a frame between sections.
          // Skip its additional 100 ms timer while keeping the same CFI spacing.
          openedBook.locations.pause = 0;
          await openedBook.locations.generate(600);
        }
        if (!active()) return;
        openedBook.leafLocationsReady = Boolean(openedBook.locations.length());
        if (!restoredLocations) b.locations = openedBook.locations.save();
        const cur = session.rendition?.currentLocation();
        if (cur?.start?.cfi) {
          b.progress = Math.max(0, Math.min(100, openedBook.locations.percentageFromCfi(cur.start.cfi) * 100));
          if (realBook.enabled()) realBook.updateBinding();
          position.updateReaderStatus(cur);
        }
        if ($('#dialog')?.open) {
          if (!restoredLocations && openedBook.leafLocationsReady) {
            $('#jump-page-form')?.dispatchEvent(new Event('leaf:locations-ready'));
          }
          $('.toc-list')?.dispatchEvent(new Event('leaf:locations-ready'));
        }
        store.save();
      })().catch(() => {});

      clock.noteActivity();
      clock.syncReading();
    } catch (e) {
      if (!active()) return;
      const loader = $('#reader-loading');
      if (loader) loader.hidden = true;
      toast('Unable to open book: ' + e.message);
      closeReader();
    }
  }

  function closeReader() {
    clock.pauseReading();
    tools.setTimer(0);
    tools.expandTools(false);
    readerRequest++;
    realBook?.dispose(true);
    $('#reader').hidden = true;
    $('#main').inert = false;
    if ($('.sidebar')) $('.sidebar').inert = false;
    document.body.style.overflow = '';
    session.selected = null;
    $('#selection').hidden = true;
    const loader = $('#reader-loading');
    if (loader) loader.hidden = true;
    speech.stopTTS();
    window.speechSynthesis?.cancel();
    disposeReader();
    session.current = null;
    controls?.quiet(false);
    onClose?.();
    render();
    const target = session.returnFocus && $(session.returnFocus);
    (target || $('#main [role="main"]') || $('.brand'))?.focus({ preventScroll: true });
    session.returnFocus = null;
  }
  return { openBook, closeReader };
}
