import { animatePage, pageMotion } from './paper.js';

export function swipeDirection(dx, dy, { flow, swipes }, rtl, threshold = 48) {
  if (swipes === 'off') return 0;
  const x = Math.abs(dx), y = Math.abs(dy);
  if (x >= threshold && x > y * 1.5) return (rtl ? dx > 0 : dx < 0) ? 1 : -1;
  if (flow === 'paginated' && swipes !== 'horizontal' && y >= threshold && y > x * 1.5) {
    return dy < 0 ? 1 : -1;
  }
  return 0;
}

export function createPageTurn(session, prefs, clock) {
  let pending;
  const blocked = (rendition, direction) =>
    !rendition || (direction > 0 ? rendition.location?.atEnd : rendition.location?.atStart);
  const side = direction => session.book?.package?.metadata?.direction === 'rtl' ? -direction : direction;
  const motion = () => {
    if (session.current?.realBook !== true && prefs.flow !== 'paginated') return 'none';
    return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'none' : pageMotion(session.current, prefs);
  };

  let preview;
  function cancel() {
    if (!preview) return;
    delete preview.dataset.drag;
    preview.style.removeProperty('--pull');
    preview = null;
  }

  function drag(direction, distance) {
    if (!direction || pending || blocked(session.rendition, direction)) return cancel();
    const style = motion();
    if (style !== 'turn' && style !== 'curl') return cancel();
    const mount = document.querySelector('#viewer .reader-mount');
    if (!mount) return;
    preview = mount;
    const pull = Math.min(mount.clientWidth * .15, (distance - 12) * .45);
    mount.dataset.drag = side(direction) > 0 ? 'next' : 'previous';
    mount.style.setProperty('--pull', Math.max(0, pull) + 'px');
  }

  async function turn(direction, swipe = false) {
    const rendition = session.rendition;
    const entry = session.current;
    if (blocked(rendition, direction) || pending === rendition) return cancel();
    clock.noteActivity();
    const navigate = () => direction > 0 ? rendition.next() : rendition.prev();
    const style = swipe ? motion() : 'none';
    const real = entry?.realBook === true;
    const active = () => session.rendition === rendition && (entry?.realBook === true) === real;
    pending = rendition;
    try {
      if (style === 'none') {
        cancel();
        await navigate();
      } else {
        await animatePage(style, side(direction), navigate, active, cancel);
      }
    } finally {
      if (pending === rendition) {
        pending = null;
        cancel();
      }
    }
  }
  return { turn, drag, cancel };
}
