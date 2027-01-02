import { createLeaf } from './leaf-curl.js';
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

  let preview, leaf, leafSide;
  function cancel(rollback = false) {
    const current = leaf;
    if (current) {
      if (rollback && !pending) {
        current.settle(false).then(() => {
          if (leaf === current) cancel();
        });
        return;
      }
      leaf = null;
      current.remove();
    }
    if (preview) {
      delete preview.dataset.drag;
      preview.style.removeProperty('--pull');
      preview = null;
    }
  }

  function beginCurl(mount, direction) {
    const physical = side(direction);
    if (leaf && leafSide !== physical) cancel();
    if (!leaf) {
      leafSide = physical;
      const spread = session.rendition.manager?.layout?.divisor === 2;
      try {
        leaf = createLeaf(mount, physical, spread);
      } catch {
        // Canvas may be unavailable or a chapter frame may be unloading.
        // Keep the live page usable and fall back to direct navigation.
        return null;
      }
    }
    return leaf;
  }

  function drag(direction, distance, grip) {
    if (pending) return;
    if (!direction || blocked(session.rendition, direction)) return cancel();
    const style = motion();
    if (style !== 'slide' && style !== 'curl') return cancel();
    const mount = document.querySelector('#viewer .reader-mount');
    if (!mount) return;
    if (style === 'curl') {
      beginCurl(mount, direction)?.move(distance, grip);
      return;
    }
    preview = mount;
    const pull = Math.min(mount.clientWidth * .15, (distance - 12) * .45);
    mount.dataset.drag = side(direction) > 0 ? 'next' : 'previous';
    mount.style.setProperty('--pull', Math.max(0, pull) + 'px');
  }

  async function turn(direction, swipe = false) {
    const rendition = session.rendition;
    const entry = session.current;
    if (pending === rendition) return;
    if (blocked(rendition, direction)) return cancel();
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
      } else if (style === 'curl') {
        const mount = document.querySelector('#viewer .reader-mount');
        const sheet = mount && beginCurl(mount, direction);
        if (sheet) {
          await sheet.settle(true);
          // Removing a sheet also resolves its animation promise. A resize,
          // visibility change or closed book must not commit that turn.
          if (leaf !== sheet) return;
        }
        if (active()) await navigate();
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
  return { turn, drag, cancel, busy: () => Boolean(pending) };
}
