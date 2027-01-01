// The browser snapshots only rendered pages. No chapter HTML is copied
// out of the sanitized frame.
export function pageMotion(entry, prefs) {
  if (entry?.realBook !== true) return prefs.motion;
  return ['turn', 'fade', 'none'].includes(entry.pageMotion) ? entry.pageMotion : 'curl';
}

let transition;
export function finishTurn() {
  transition?.skipTransition();
}

export async function animatePage(style, side, navigate, active, release) {
  const root = document.documentElement;
  const mount = document.querySelector('#viewer .reader-mount');
  const curl = style === 'curl';
  const slide = style === 'turn';
  const direction = side > 0 ? 'next' : 'previous';
  let sheet;
  if (curl) {
    sheet = document.createElement('div');
    sheet.className = 'paper-fold';
    sheet.setAttribute('aria-hidden', 'true');
    root.dataset.curl = direction;
    root.style.setProperty('--lift', mount.style.getPropertyValue('--pull') || '0px');
    document.body.append(sheet);
  } else if (slide) {
    root.dataset.slide = direction;
  }

  let movement, effect;
  try {
    if ((curl || slide) && document.startViewTransition) {
      try {
        effect = document.startViewTransition(() => {
          release();
          // epub.js uses animation frames to navigate. Waiting for its
          // promise inside the snapshot callback would block those frames.
          if (active()) {
            movement = navigate();
            movement.catch(() => effect.skipTransition());
          }
        });
      } catch { /* Use the local animation below. */ }
    }
    if (effect) {
      transition = effect;
      effect.ready.catch(() => {}); // A skipped effect still runs the callback.
      effect.finished.catch(() => {});
      await effect.updateCallbackDone;
      if (!active()) effect.skipTransition();
      await Promise.all([movement, effect.finished]);
    } else {
      release();
      if (sheet) sheet.classList.add('plain-fold');
      await navigate();
      if (!active()) return;
      if (sheet) {
        await sheet.getAnimations?.()[0]?.finished.catch(() => {});
      } else {
        const from = slide ? { transform: 'translateX(' + side * 7 + '%)', opacity: .8 } : { opacity: .55 };
        mount.animate?.([from, { transform: 'none', opacity: 1 }],
          { duration: 220, easing: 'cubic-bezier(.2,.7,.25,1)' });
      }
    }
  } finally {
    if (transition === effect) transition = null;
    sheet?.remove();
    delete root.dataset.curl;
    delete root.dataset.slide;
    root.style.removeProperty('--lift');
  }
}
