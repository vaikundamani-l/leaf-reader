import assert from 'node:assert/strict';
import { foldGeometry, pullDistance } from '../../src/reader/leaf-curl.js';
import { defaultPreferences } from '../../src/settings/preferences.js';
import { pageMotion } from '../../src/reader/paper.js';
import { createPageTurn } from '../../src/reader/turns.js';

const prefs = { flow: 'scrolled-doc', motion: 'fade' };
assert.equal(pageMotion({}, prefs), 'fade');
assert.equal(pageMotion({ realBook: true }, prefs), 'curl');
assert.equal(pageMotion({ realBook: 'true' }, prefs), 'fade');
assert.equal(pageMotion({}, defaultPreferences), 'curl');
assert.equal(pageMotion({}, { motion: 'turn' }), 'curl');
assert.equal(pageMotion({ realBook: true, pageMotion: 'turn' }, prefs), 'slide');
for (const pageMotionChoice of ['curl', 'fade', 'slide', 'none']) {
  assert.equal(pageMotion({}, { motion: pageMotionChoice }), pageMotionChoice);
  assert.equal(pageMotion({ realBook: true, pageMotion: pageMotionChoice }, prefs), pageMotionChoice);
}

// The edge follows the hand in either layout. The paper cannot stretch.
assert.equal(pullDistance(12, 50, 600), 0);
assert.equal(pullDistance(200, 70, 600), 270);
assert.equal(pullDistance(400, 360, 600), 600);
for (const page of [320, 640]) {
  const width = 640;
  let previous = width;
  for (let n = 0; n <= 100; n++) {
    const { tip, reverse, radius, bend } = foldGeometry(width, page, 320, 2 * page * n / 100);
    assert.ok(tip <= previous && radius >= 0 && reverse >= 0);
    assert.ok(bend >= width - page && bend + radius <= width);
    assert.ok(Math.abs(bend - (width - page) + Math.PI * radius + reverse - page) < 1e-6);
    previous = tip;
  }
  assert.equal(previous, width - 2 * page);
}

let calls = 0;
const session = {
  current: { realBook: true },
  rendition: {
    next: async () => calls++,
    prev: async () => calls--,
    location: { atStart: true },
  },
};
const { turn } = createPageTurn(session, prefs, { noteActivity() {} });
globalThis.matchMedia = () => ({ matches: false });
await turn(-1);
assert.equal(calls, 0);
globalThis.matchMedia = () => ({ matches: true });
await turn(1, true);
assert.equal(calls, 1);
session.rendition.location.atStart = false;
globalThis.matchMedia = () => ({ matches: false });
await turn(1); // Explicit controls navigate without any page animation.
assert.equal(calls, 2);
await turn(-1);
session.current.pageMotion = 'none';
globalThis.matchMedia = () => ({ matches: false });
await turn(-1, true);
assert.equal(calls, 0);
assert.deepEqual(prefs, { flow: 'scrolled-doc', motion: 'fade' });
console.log('PASS per-book transitions, boundaries, reduced motion and Classic preferences');
