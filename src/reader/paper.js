// 'turn' was the original Classic default. An explicit slide remains
// available in both modes, including the old per-book slide selection.
export function pageMotion(entry, prefs) {
  const real = entry?.realBook === true;
  const value = real ? entry.pageMotion : prefs.motion;
  if (value === 'turn' && real) return 'slide';
  return ['slide', 'fade', 'none'].includes(value) ? value : 'curl';
}

let transition;
export function finishTurn() {
  transition?.skipTransition();
}

// Optional flat slide and fade. The finger-driven curl has its own renderer.
export async function animatePage(style, side, navigate, active, release) {
  const root = document.documentElement;
  const mount = document.querySelector('#viewer .reader-mount');
  const slide = style === 'slide';
  if (slide) root.dataset.slide = side > 0 ? 'next' : 'previous';
  let movement, effect;
  try {
    if (slide && document.startViewTransition) {
      try {
        effect = document.startViewTransition(() => {
          release();
          // epub.js needs animation frames to navigate.
          if (active()) {
            movement = navigate();
            movement.catch(() => effect.skipTransition());
          }
        });
      } catch { /* Use the local animation below. */ }
    }
    if (effect) {
      transition = effect;
      effect.ready.catch(() => {});
      effect.finished.catch(() => {});
      await effect.updateCallbackDone;
      if (!active()) effect.skipTransition();
      await Promise.all([movement, effect.finished]);
    } else {
      release();
      await navigate();
      if (!active()) return;
      const from = slide ? { transform: 'translateX(' + side * 7 + '%)', opacity: .8 } : { opacity: .55 };
      mount?.animate?.([from, { transform: 'none', opacity: 1 }],
        { duration: 220, easing: 'cubic-bezier(.2,.7,.25,1)' });
    }
  } finally {
    if (transition === effect) transition = null;
    delete root.dataset.slide;
  }
}
