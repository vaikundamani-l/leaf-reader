import { curlPage, pageMotion } from './paper.js';

export function swipeDirection(dx, dy, { flow, swipes }, rtl) {
  if (swipes === 'off') return 0;
  const x = Math.abs(dx), y = Math.abs(dy);
  if (x >= 48 && x > y * 1.5) return (rtl ? dx > 0 : dx < 0) ? 1 : -1;
  if (flow === 'paginated' && swipes !== 'horizontal' && y >= 48 && y > x * 1.5) {
    return dy < 0 ? 1 : -1;
  }
  return 0;
}

export function createPageTurn(session, prefs, clock) {
  let animation, turning;
  return async direction => {
    const rendition = session.rendition;
    if (!rendition || turning === rendition) return;
    clock.noteActivity();
    const before = session.current?.cfi;
    const motion = pageMotion(session.current, prefs);
    const rtl = session.book?.package?.metadata?.direction === 'rtl';
    const side = rtl ? -direction : direction;
    const navigate = () => direction > 0 ? rendition.next() : rendition.prev();
    const paged = session.current?.realBook === true || prefs.flow === 'paginated';
    if (!paged || motion === 'none' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return navigate();
    }
    if (motion === 'curl') {
      if (direction > 0 ? rendition.location?.atEnd : rendition.location?.atStart) return;
      turning = rendition;
      try {
        await curlPage(side, navigate, () => session.rendition === rendition && session.current?.realBook === true);
      } finally {
        if (turning === rendition) turning = null;
      }
      return;
    }
    await navigate();
    requestAnimationFrame(() => {
      if (rendition !== session.rendition || session.current?.cfi === before) return;
      const mount = document.querySelector('#viewer .reader-mount');
      animation?.cancel();
      const from = motion === 'fade' ? { opacity: 0.55 } : {
        transformOrigin: side > 0 ? 'left center' : 'right center',
        transform: 'perspective(1200px) rotateY(' + side * 5 + 'deg) translateX(' + side * 14 + 'px)',
        opacity: 0.75
      };
      animation = mount?.animate?.([from, {opacity: 1, transform: 'none'}],
        {duration: 190, easing: 'ease-out'});
    });
  };
}
