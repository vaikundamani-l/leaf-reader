import { $ } from '../shared/dom.js';
import { safe, toast } from '../shared/feedback.js';

// RealBook uses the same rendition, annotations and CFI as Classic. Only the
// presentation belongs to a book. Global font, flow and width settings survive.
export function createRealBook({ session, store, tools }) {
  const reader = $('#reader');
  const viewer = $('#viewer');
  const button = $('#realbook-toggle');
  const spine = $('#book-spine');
  spine.onclick = () => showControls(!reader.classList.contains('show-controls'));
  const enabled = () => session.current?.realBook === true;
  const flow = () => enabled() ? 'paginated' : store.prefs.flow;
  const spread = () => enabled() ? 'auto' : store.prefs.spread || 'none';
  // epub.js treats zero as the default threshold when opening a book.
  const minSpreadWidth = () => enabled() ? 1 : 800;
  let display;
  let resizeFrame;
  let reflow;

  function showControls(visible) {
    const expanded = reader.classList.toggle('show-controls', visible && enabled());
    spine.setAttribute('aria-expanded', String(expanded));
    tools.expandTools(false);
    if (!visible && reader.contains(document.activeElement) && !viewer.contains(document.activeElement)) {
      reader.focus({ preventScroll: true });
    }
  }

  function releaseScreen(close = false) {
    const previous = display;
    display = null;
    if ((close || previous?.owned) && document.fullscreenElement === document.documentElement) {
      document.exitFullscreen().catch(() => {});
    }
  }

  async function requestScreen() {
    if (display || !matchMedia('(pointer: coarse)').matches) return;
    const current = display = {};
    if (!document.fullscreenElement && document.fullscreenEnabled && navigator.userActivation?.isActive !== false) {
      try {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        if (display !== current) {
          if (display) display.owned = true;
          else if (document.fullscreenElement) await document.exitFullscreen();
          return;
        }
        current.owned = true;
      } catch { /* The page still fills the available viewport. */ }
    }
  }

  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) releaseScreen();
  });
  window.addEventListener('pagehide', () => releaseScreen());

  function updateBinding() {
    const entry = session.current;
    const { binding, lamp } = entry || {};
    reader.dataset.binding = ['claret', 'indigo'].includes(binding) ? binding : 'spruce';
    reader.dataset.lamp = ['front', 'right'].includes(lamp) ? lamp : 'left';
    reader.classList.toggle('ivory', store.prefs.theme === 'paper');
    const fraction = Math.max(0, Math.min(1, (Number(entry?.progress) || 0) / 100));
    const rtl = session.book?.package?.metadata?.direction === 'rtl';
    reader.style.setProperty('--read', String(rtl ? 1 - fraction : fraction));
  }

  function apply(showHint = false) {
    const active = enabled();
    reader.classList.toggle('realbook', active);
    if (!active) reader.classList.remove('ivory');
    reader.classList.remove('show-controls');
    spine.setAttribute('aria-expanded', 'false');
    button.textContent = active ? 'Classic' : '3D';
    button.title = active ? 'Return to Classic' : 'Open RealBook 3D';
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', String(active));
    if (active) {
      reader.classList.remove('quiet');
      $('#leave-quiet').hidden = true;
      updateBinding();
      void requestScreen();
      if (showHint) toast(store.prefs.swipes === 'off'
        ? 'Tap the spine for page controls'
        : 'Swipe to turn · Tap the spine for controls');
    } else releaseScreen();
  }

  function resize() {
    if (!enabled()) return;
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      const rendition = session.rendition;
      if (!enabled() || !rendition?.location?.start || !viewer.clientWidth || !viewer.clientHeight) return;
      rendition.resize('100%', '100%', session.current.cfi);
    });
  }

  // A mode change also changes the space available to epub.js, even if the
  // browser viewport itself did not resize.
  new ResizeObserver(resize).observe(viewer);

  // epub.js can resolve a CFI before the final fonts and columns settle.
  // Check the first character, since a collapsed caret at a column break can
  // also refer to the end of the preceding line.
  async function displayAt(rendition, anchor) {
    await rendition.display(anchor);
    if (!anchor?.startsWith?.('epubcfi(')) return;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (rendition !== session.rendition) return;
    const range = rendition.getRange(anchor);
    const frame = range?.startContainer.ownerDocument.defaultView?.frameElement;
    if (!frame) return;
    const node = range.startContainer;
    if (range.collapsed && node.nodeType === Node.TEXT_NODE && range.startOffset < node.length) {
      range.setEnd(node, range.startOffset + 1);
    }
    const rect = range.getBoundingClientRect();
    const origin = frame.getBoundingClientRect();
    const bounds = viewer.getBoundingClientRect();
    const x = origin.left + rect.left, y = origin.top + rect.top;
    if (x < bounds.left || x >= bounds.right || y < bounds.top || y >= bounds.bottom) {
      await rendition.display(anchor);
    }
  }

  const toggle = safe(async () => {
    if (button.hasAttribute('aria-busy')) return;
    const entry = session.current;
    const rendition = session.rendition;
    if (!entry || !rendition || session.firstDisplay) return;
    // A single page and a spread rarely begin at the same word. If the
    // reader hasn't moved, use the original word on the return trip.
    const anchor = reflow && reflow.start === entry.cfi ? reflow.anchor : entry.cfi || rendition.currentLocation()?.start?.cfi;
    reflow = null;
    button.setAttribute('aria-busy', 'true');
    try {
      const oldFlow = flow();
      entry.realBook = !enabled();
      // Change the column policy before resizing. epub.js caches its stage
      // size in spread(), which would otherwise leave the old frame clipped.
      // Classic may already use 'auto' with a different width threshold.
      if (oldFlow === flow()) rendition.spread(spread(), minSpreadWidth());
      apply(true);
      tools.expandTools(false);
      $('#selection').hidden = true;
      reader.focus({ preventScroll: true });
      if (oldFlow !== flow()) {
        rendition.flow(flow());
        // Changing axes restores epub.js's initial spread policy. Apply the
        // current policy after that reset, before it displays the new columns.
        if (flow() === 'paginated') rendition.spread(spread(), minSpreadWidth());
      } else rendition.resize('100%', '100%', anchor);
      // Resizing can discard the first frame before it reports a location.
      // In that case redisplay the opening page in the new column layout.
      await displayAt(rendition, anchor);
      if (anchor) {
        if (rendition !== session.rendition) return;
        reflow = { anchor, start: rendition.currentLocation()?.start?.cfi };
      }
    } finally {
      button.removeAttribute('aria-busy');
    }
    await store.save();
  });
  button.onclick = toggle;

  function dispose(close = false) {
    cancelAnimationFrame(resizeFrame);
    reflow = null;
    releaseScreen(close);
    reader.classList.remove('realbook', 'show-controls', 'ivory');
    spine.setAttribute('aria-expanded', 'false');
  }

  return { enabled, flow, spread, minSpreadWidth, updateBinding, displayAt, apply, dispose, toggle, showControls };
}
