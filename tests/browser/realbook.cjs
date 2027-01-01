const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { launchBrowser } = require('../support/browser.cjs');

async function run() {
  const { close, send, evaluate, url, consoleErrors } = await launchBrowser();
  const click = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  async function waitFor(expression, description) {
    for (let i = 0; i < 120; i++) {
      if (await evaluate(expression)) return;
      await delay(60);
    }
    assert.fail(description);
  }
  const open = '[data-book-id="demo-room"] .book-open';
  const location = 'history.state?.leafReader?.cfi';
  const page = 'document.querySelector("#viewer iframe")';
  const full = `document.querySelector('#reader').classList.contains('realbook') &&
    document.querySelector('#viewer').clientWidth === innerWidth &&
    ${page}?.clientHeight === innerHeight`;
  // Check actual EPUB text ranges on both sides of the spine.
  const facing = `(() => {
    const frame = ${page};
    const doc = frame?.contentDocument;
    if (!doc?.body) return false;
    const style = getComputedStyle(doc.body);
    const pitch = parseFloat(style.columnWidth) + parseFloat(style.columnGap);
    if (Math.abs(pitch * 2 - innerWidth) > 1) return false;
    const range = doc.createRange();
    range.selectNodeContents(doc.body);
    const offset = frame.getBoundingClientRect().left;
    const lines = Array.from(range.getClientRects()).filter(r => r.width && r.height);
    return [0, innerWidth / 2].every(x => lines.some(r =>
      r.left + offset >= x && r.right + offset <= x + innerWidth / 2));
  })()`;
  async function changeFlow(value) {
    await click('#appearance');
    await evaluate(`(() => {
      const mode = document.querySelector('#dialog-body option[value="scrolled-doc"]').parentElement;
      mode.value = ${JSON.stringify(value)};
      mode.dispatchEvent(new Event('change'));
    })()`);
    await click('#dismiss');
    await waitFor('!history.state?.leafReader?.dialog', 'Appearance should close');
  }
  async function tap(x, y) {
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  try {
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 640, height: 320, deviceScaleFactor: 1, mobile: true,
    });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await send('Page.navigate', { url });
    await waitFor('!!document.querySelector(' + JSON.stringify(open) + ')', 'Shelf did not load');
    await click(open);
    await waitFor(page + '?.contentDocument?.body && ' + location, 'No EPUB position');
    await delay(300);
    assert.equal(await evaluate('document.querySelector("#reader").matches(".realbook")'), false);
    // Switching away from vertical flow resets the column policy in epub.js.
    const scrolling = page + '?.contentDocument?.body?.style.touchAction.includes("pan-y")';
    await changeFlow('scrolled-doc');
    await waitFor(scrolling, 'Classic should start scrolling');
    await click('#realbook-toggle');
    await waitFor(full, 'RealBook from scroll should use the full viewport');
    await waitFor(facing, 'Vertical scroll must switch to two facing pages');
    await delay(350);
    await click('#realbook-toggle');
    await waitFor(scrolling, 'Classic should restore continuous scroll');
    await changeFlow('paginated');
    await waitFor(page + '?.contentDocument?.body?.style.touchAction === "pinch-zoom"',
      'Classic should return to paginated gestures');
    await delay(350);
    // Keep enough text for two complete spreads of this short sample.
    await click('#appearance');
    await click('.presets button:last-child');
    await click('#dismiss');
    await waitFor('!history.state?.leafReader?.dialog', 'Appearance should close');
    await delay(350);
    const start = await evaluate(location);
    await click('#realbook-toggle');
    await waitFor(full, 'The actual EPUB must fill the viewport');
    await waitFor(facing, '3D should show two live pages below the automatic spread threshold');
    await delay(500);
    assert.deepEqual(await evaluate(`(() => {
      const binding = document.querySelector('.book-binding');
      return [binding.offsetWidth, binding.offsetHeight, getComputedStyle(binding).pointerEvents];
    })()`), [640, 320, 'none']);
    assert.equal(await evaluate('getComputedStyle(document.querySelector(".reader-top")).visibility'), 'hidden');
    assert.equal(await evaluate('document.querySelector("#viewer canvas")'), null);
    await evaluate(`window.turnStarted = false;
      new MutationObserver(changes => {
        if (changes.some(change => change.attributeName === 'data-curl')) window.turnStarted = true;
      }).observe(document.documentElement, {attributes:true});`);
    await tap(590, 150);
    await waitFor(location + ' !== ' + JSON.stringify(start) + ' && !document.querySelector(".paper-fold")',
      'An edge tap should animate and advance the live book');
    assert.ok(await evaluate('window.turnStarted'));
    const secondSpread = await evaluate(location);
    await tap(320, 150);
    await waitFor('document.querySelector("#reader").matches(".show-controls")', 'Center tap should reveal tools');
    await click('#bookmark');
    await waitFor('document.querySelector("#bookmark").classList.contains("marked")', 'Bookmark not saved');
    await click('#realbook-toggle');
    await waitFor(page + '?.clientHeight < innerHeight && document.querySelector(".epub-container")?.scrollLeft > 0',
      'Classic must return to the same passage after reflow');
    await delay(400);
    assert.equal(await evaluate(facing), false, 'Classic should restore single-page mode');
    assert.equal(await evaluate('document.querySelector(".book-binding").offsetWidth'), 0);
    await click('#appearance');
    await click('.realbook-choice');
    await waitFor(full, 'Appearance should switch to RealBook');
    await waitFor(facing, 'Re-entering 3D should restore facing pages');
    await waitFor(location + ' === ' + JSON.stringify(secondSpread),
      'Switching through Classic must not drift to the previous spread');
    await delay(650);
    await evaluate('document.querySelector("#reader").dispatchEvent(new KeyboardEvent("keydown", {key:"Escape",bubbles:true}))');
    await click('#close-reader');
    await waitFor('document.querySelector("#reader").hidden', 'Library should be restored');
    await click(open);
    await waitFor(full, 'Reopening the book should remember its presentation');
    await waitFor(facing, 'Opening a saved 3D book should preserve two pages');
    await delay(450);
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
    });
    await evaluate('window.turnStarted = false');
    const before = await evaluate(location);
    assert.equal(before, secondSpread, 'Reopening should keep the same visible spread');
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 140, y: 160 }] });
    await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 470, y: 160 }] });
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await waitFor(location + ' !== ' + JSON.stringify(before), 'Horizontal swipe did not turn the page');
    assert.equal(await evaluate('window.turnStarted'), false);
    await tap(320, 150);
    await waitFor('document.querySelector("#reader").matches(".show-controls")', 'Missing controls');
    await click('#close-reader');
    await waitFor('document.querySelector("#reader").hidden', 'Library did not reopen');
    await click('[data-book-id="demo-garden"] .book-open');
    await waitFor(page + '?.contentDocument?.body && ' + location, 'Second EPUB did not load');
    assert.equal(await evaluate('document.querySelector("#reader").matches(".realbook")'), false);
    assert.deepEqual(consoleErrors, []);
    console.log('PASS two-page EPUB, animated turns, bookmark, reflow, saved book mode, reduced motion and swipe');
  } finally {
    await close();
  }
}
run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
