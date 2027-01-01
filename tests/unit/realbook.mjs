import assert from 'node:assert/strict';
import { pageMotion } from '../../src/reader/paper.js';
import { createPageTurn } from '../../src/reader/turns.js';

const prefs = { flow: 'scrolled-doc', motion: 'fade' };
assert.equal(pageMotion({}, prefs), 'fade');
assert.equal(pageMotion({ realBook: true }, prefs), 'curl');
assert.equal(pageMotion({ realBook: 'true' }, prefs), 'fade');
for (const pageMotionChoice of ['fade', 'turn', 'none']) {
  assert.equal(pageMotion({ realBook: true, pageMotion: pageMotionChoice }, prefs), pageMotionChoice);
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
