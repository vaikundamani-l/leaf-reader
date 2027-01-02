import assert from 'node:assert/strict';
import { foldGeometry, foldPose, pullDistance, settleDuration } from '../../src/reader/leaf-curl.js';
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

// Both margins of the fold stay on the outgoing page. A change of
// grip reverses the lift, and every corner lands flat at the end.
for (const [width, height] of [[360, 840], [1080, 680], [640, 280]]) {
  for (const page of [width, width / 2]) {
    for (const grip of [0, .25, .5, .75, 1]) {
      for (const fraction of [0, .02, .25, .5, .85, .99, 1]) {
        const pull = 2 * page * fraction;
        const { tip, tilt, rise, edge } = foldPose(width, page, height, pull, grip, 0);
        for (const y of [0, height]) {
          const x = edge + tilt * (y - grip * height);
          assert.ok(x >= width - page - 1e-6 && x <= width + 1e-6);
        }
        assert.equal(tip, width - pull);
        if (fraction === 0 || fraction === 1 || grip === .5) assert.ok(!rise && !tilt);
        else assert.equal(Math.sign(rise), Math.sign(.5 - grip));
      }
    }
    const drag = dy => foldPose(width, page, height, page * .8, .5 + dy, dy);
    assert.ok(drag(.1).rise > 0 && drag(-.1).rise < 0);
  }
}

const held = settleDuration(true, .4, 2, true);
assert.equal(held, settleDuration(true, .4, 0, false));
assert.ok(settleDuration(true, .4, 2, false) < held);
assert.ok(settleDuration(true, .8, 0, false) < held);
assert.equal(settleDuration(true, 1, 0, false), 0);
assert.equal(settleDuration(false, 0, 2, false), 0);
assert.equal(settleDuration(false, .1, 2, false), settleDuration(false, .1, 0, true));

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
