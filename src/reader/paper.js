// The browser snapshots the visible EPUB (including images and annotations).
// No chapter HTML is copied out of its sanitized frame.
export function pageMotion(entry, prefs) {
  if (entry?.realBook !== true) return prefs.motion;
  return ['turn', 'fade', 'none'].includes(entry.pageMotion) ? entry.pageMotion : 'curl';
}

export async function curlPage(side, navigate, active) {
  const root = document.documentElement;
  const sheet = document.createElement('div');
  sheet.className = 'paper-fold';
  sheet.setAttribute('aria-hidden', 'true');
  root.dataset.curl = side > 0 ? 'next' : 'previous';
  document.body.append(sheet);
  let transition, movement;
  try {
    if (document.startViewTransition) {
      try {
        transition = document.startViewTransition(() => {
          // epub.js queues work on animation frames. Allow the new live
          // snapshot to paint while the old page peels off above it.
          if (active()) {
            movement = navigate();
            movement.catch(() => transition.skipTransition());
          }
        });
      } catch { /* Fall through to the ordinary turn on older engines. */ }
    }
    if (transition) {
      transition.ready.catch(() => {}); // A skipped animation still applies the update.
      transition.finished.catch(() => {});
      await transition.updateCallbackDone;
      if (!active()) transition.skipTransition();
      await Promise.all([movement, transition.finished]);
    } else {
      sheet.classList.add('plain-fold');
      await navigate();
      const effect = sheet.getAnimations?.()[0];
      if (effect && active()) await effect.finished.catch(() => {});
    }
  } finally {
    sheet.remove();
    delete root.dataset.curl;
  }
}
