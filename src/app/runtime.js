import { createWebReader } from '../web/reader.js';
import { createPrivateLibrary, readerStorage } from '../library/private.js';
import { createReopenCache } from '../reader/reopen.js';
import { renderLayout } from './layout.js';
import { createRouter } from './router.js';
import { createClock } from '../insights/clock.js';
import { createInsights } from '../insights/page.js';
import { bindImports } from '../library/import.js';
import { createBookMenu } from '../library/options.js';
import { createLibrary } from '../library/page.js';
import { createAppearance } from '../reader/appearance.js';
import { bindReaderControls } from '../reader/controls.js';
import { createRealBook } from '../reader/realbook.js';
import { createReader } from '../reader/engine.js';
import { createPosition } from '../reader/position.js';
import { createSpeech } from '../reader/speech.js';
import { createTools } from '../reader/tools.js';
import { createSettings } from '../settings/page.js';
import { $ } from '../shared/dom.js';
import { toast } from '../shared/feedback.js';
import { loadLibrary } from '../storage/library.js';
import { createAnnotations } from '../study/annotations.js';
import { createLookup } from '../study/lookup.js';
import { createNotebook } from '../study/notebook.js';

window.addEventListener('unhandledrejection', e => {
  toast(e.reason?.message || 'Unable to complete that action.');
  e.preventDefault();
});

// The classic and React entry points share a single set of reader controllers.
export async function start({ draw, offline = true } = {}) {
  const store = await loadLibrary();
  const app = { view: 'library' };
  store.reopen = createReopenCache();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) store.reopen.clear();
  });
  const session = {
    current: null,
    privateRoutes: new Map(),
    book: null,
    rendition: null,
    firstDisplay: null,
    selected: null,
    returnFocus: null,
  };

  // Event callbacks run after every controller is connected.
  const readingStore = readerStorage(store, session);
  const clock = createClock({
    session,
    store: readingStore,
    isSpeaking: () => speech.playing,
    onVisible() {
      if (tools.active) tools.updateTimer();
      if (!session.current) insights.updateGoal();
    },
  });
  const closeReader = () => reader.closeReader();
  const router = createRouter({
    app,
    session,
    store,
    clock,
    render,
    closeReader,
    openBook: (entry, target) => reader.openBook(entry, target),
    resetFilters: () => library.resetFilters(),
    selectCollection: name => library.setCollectionFilter(name),
  });
  const privateLibrary = createPrivateLibrary({
    store, session, router, render, closeReader, resetFilters: () => library.resetFilters(),
  });
  const web = createWebReader({ router, session, store, render });
  const tools = createTools({ router, stopSpeech: () => { speech.stopTTS(); session.media?.pause?.(); } });
  const speech = createSpeech({ clock, router, session, tools });
  const realBook = createRealBook({ session, store, tools });
  const styles = createAppearance({ router, session, store, realBook });
  const notes = createAnnotations({ router, session, store: readingStore });
  const lookup = createLookup({ router, session, store: readingStore });
  const position = createPosition({ notes, router, session, store: readingStore });
  const reading = { clock, realBook, notes, position, router, session, speech, store: readingStore, styles, tools };
  const controls = bindReaderControls({ ...reading, closeReader, lookup, web });
  const reader = createReader({ ...reading, controls, render, onClose: privateLibrary.ended });

  const { bookMenu } = createBookMenu({ render, router, session, store, privateLibrary });
  const library = createLibrary({ app, bookMenu, render, router, store, privateLibrary });
  const imports = bindImports({ render, store, router, web, managed: Boolean(draw) });
  const insights = createInsights({ render, router, store });
  const { settingsPage } = createSettings({ app, insights, library, render, store, styles });
  const { savedPage } = createNotebook({ app, render, router, store });

  function render() {
    const pages = { app, store, library, insights, savedPage, settingsPage };
    if (draw) {
      draw({ ...pages, imports, router, bookMenu, privateLibrary, web, render });
    } else renderLayout(pages);
  }

  styles.applyAppearance();
  const route = router.currentRoute();
  if (draw && route?.bookId) render();
  if (route) await router.restoreRoute(route);
  else {
    router.writeRoute(router.shelfRoute(), true);
    render();
  }
  if (offline && 'serviceWorker' in navigator) {
    navigator.serviceWorker
      .register('./sw.js')
      .catch(() => toast('Offline setup failed. Reading is still available online.'));
  }
}
