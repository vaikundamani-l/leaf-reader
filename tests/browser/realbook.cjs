const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { launchBrowser } = require('../support/browser.cjs');
const checkPrint = require('./leaf-print.cjs');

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
    document.querySelector('.reader-mount')?.offsetWidth < innerWidth &&
    document.querySelector('.reader-mount')?.offsetWidth > innerWidth * .88 &&
    Math.abs(${page}?.clientHeight - document.querySelector('.reader-mount')?.clientHeight) <= 1`;
  // Check actual EPUB text ranges on both sides of the spine.
  const facing = `(() => {
    const frame = ${page};
    const doc = frame?.contentDocument;
    if (!doc?.body) return false;
    const style = getComputedStyle(doc.body);
    const pitch = parseFloat(style.columnWidth) + parseFloat(style.columnGap);
    const mount = document.querySelector('.reader-mount').getBoundingClientRect();
    if (Math.abs(pitch * 2 - mount.width) > 2) return false;
    const range = doc.createRange();
    range.selectNodeContents(doc.body);
    const offset = frame.getBoundingClientRect().left - mount.left;
    const lines = Array.from(range.getClientRects()).filter(r => r.width && r.height);
    return [0, mount.width / 2].every(x => lines.some(r =>
      r.left + offset >= x && r.right + offset <= x + mount.width / 2));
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
  async function drag(from, to, finish = 'touchEnd') {
    const bounds = `(() => {
      const r = document.querySelector('.reader-mount').getBoundingClientRect();
      return [r.left, r.top, r.width, r.height];
    })()`;
    const before = await evaluate(bounds);
    const passage = await evaluate(location);
    const point = x => [{x, y: 150}];
    await send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: point(from)});
    await send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: point(to)});
    await delay(55);
    assert.deepEqual(await evaluate(bounds), before, 'Dragging must leave the book frame in place');
    const preview = await evaluate('document.querySelector(".reader-mount").dataset.drag');
    assert.equal(await evaluate(location), passage, 'Holding the page must not commit navigation');
    if (from - to > 48 && finish === 'touchEnd') {
      const painted = await evaluate(`(() => {
        const canvas = document.querySelector('.paper-fold');
        if (!canvas || !document.querySelector('.paper-under')) return false;
        // Sample the held sheet, away from its shadow and the curved rim.
        const r = canvas.getBoundingClientRect();
        const x = Math.round((${to} - r.left + 20) * canvas.width / r.width);
        const ctx = canvas.getContext('2d');
        const {data} = ctx.getImageData(x, 0, 80, canvas.height);
        let ink = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] === 255 && data[i] < 175) ink++;
        }
        return ink > 10;
      })()`);
      assert.ok(painted, 'The raised sheet should carry print before release');
    }
    if (finish === 'resizeHeld') await evaluate("window.dispatchEvent(new Event('resize'))");
    if (finish === 'resizeRelease') {
      // Interrupt the settling animation in the same task as release.
      await evaluate(`${page}.contentDocument.addEventListener('touchend', () =>
        window.dispatchEvent(new Event('resize')), {once:true})`);
    }
    await send('Input.dispatchTouchEvent', {type: finish.startsWith('resize') ? 'touchEnd' : finish, touchPoints: []});
    return preview;
  }
  async function checkTaps() {
    const start = await evaluate(location);
    await evaluate('window.turnStarted = false');
    for (const x of [45, 590]) {
      await tap(x, 150);
      await delay(240);
      assert.equal(await evaluate(location), start, 'An edge tap must never turn a page');
    }
    assert.equal(await evaluate('window.turnStarted'), false, 'Taps should never lift the paper');
    await drag(500, 475);
    await delay(230);
    assert.equal(await evaluate('document.querySelector(".paper-fold")'), null, 'Short drags should settle back');
    await drag(480, 160, 'touchCancel');
    for (const interrupt of ['resizeRelease', 'resizeHeld']) {
      await drag(510, 190, interrupt);
      await delay(450);
      assert.equal(await evaluate(location), start, interrupt + ' should discard the interrupted turn');
      assert.equal(await evaluate('document.querySelector("#viewer canvas")'), null);
    }
    await send('Input.dispatchTouchEvent', {
      type: 'touchStart', touchPoints: [{id: 1, x: 410, y: 145}, {id: 2, x: 530, y: 155}],
    });
    await send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{id: 1, x: 295, y: 145}, {id: 2, x: 395, y: 155}],
    });
    await send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
    await delay(200);
    assert.equal(await evaluate(location), start, 'Short, canceled and two-finger drags must keep the passage');
    assert.equal(await evaluate('document.querySelector(".reader-mount").hasAttribute("data-drag")'), false);
    assert.equal(await evaluate('document.querySelector("#viewer canvas")'), null);
    await evaluate('window.turnStarted = false');
  }
  try {
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 390, height: 844, deviceScaleFactor: 1, mobile: true,
    });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
    await send('Page.navigate', { url });
    await waitFor('!!document.querySelector(' + JSON.stringify(open) + ')', 'Shelf did not load');
    await checkPrint(evaluate);
    await evaluate(`window.orientationRequests = 0;
      Object.defineProperty(screen.orientation, 'lock', {
        configurable: true, value: async () => { window.orientationRequests++; },
      });`);
    await click(open);
    await waitFor(page + '?.contentDocument?.body && ' + location, 'No EPUB position');
    await delay(300);
    assert.equal(await evaluate('document.querySelector("#reader").matches(".realbook")'), false);
    // The sample grows from one to two columns when Large print is applied.
    // A stale frame width skipped the newly visible page on the first swipe.
    await click('#appearance');
    await click('.presets button:last-child');
    await click('#dismiss');
    await waitFor(page + '?.clientWidth >= innerWidth * 2', 'Large print should expand the chapter');
    const first = await evaluate(location);
    await drag(350, 105);
    await waitFor('document.querySelector(".epub-container")?.scrollLeft > 0 && !document.querySelector(".paper-fold")',
      'The first portrait swipe should reveal the second column of the same chapter');
    await waitFor(location + ' !== ' + JSON.stringify(first), 'The second column should have its own position');
    assert.equal(await drag(55, 275), 'previous');
    await waitFor(location + ' === ' + JSON.stringify(first), 'A backward curl should restore the first column');
    await click('#realbook-toggle');
    await waitFor(full, 'RealBook should fill the portrait viewport');
    await waitFor(facing, 'Portrait should retain two facing pages');
    assert.ok(await evaluate('innerHeight > innerWidth'));
    await click('#realbook-toggle');
    await waitFor(page + '?.clientHeight < innerHeight * .9', 'Classic should restore portrait controls');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 640, height: 320, deviceScaleFactor: 1, mobile: true,
    });
    await delay(500);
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
    await evaluate(`window.turnStarted = false;
      new MutationObserver(changes => {
        if (changes.some(change => change.attributeName === 'data-curl')) window.turnStarted = true;
      }).observe(document.documentElement, {attributes:true});`);
    await checkTaps();
    assert.equal(await evaluate('window.turnStarted'), false);
    assert.equal(await drag(530, 200), 'next', 'The Classic sheet should follow the finger');
    await waitFor(location + ' !== ' + JSON.stringify(start) + ' && !document.documentElement.dataset.curl',
      'A deliberate Classic swipe should advance one page');
    assert.ok(await evaluate('window.turnStarted'));
    await evaluate('window.turnStarted = false');
    await click('#previous');
    await waitFor(location + ' === ' + JSON.stringify(start), 'Previous should return to the first page');
    assert.equal(await evaluate('window.turnStarted'), false, 'Buttons should navigate without curling');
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
    await checkTaps();
    assert.equal(await evaluate('window.turnStarted'), false);
    assert.equal(await drag(540, 160), 'next', 'The 3D leaf should lift during a swipe');
    await waitFor(location + ' !== ' + JSON.stringify(start) + ' && !document.querySelector(".paper-fold")',
      'A swipe should animate and advance the live spread');
    assert.ok(await evaluate('window.turnStarted'));
    const secondSpread = await evaluate(location);
    await tap(320, 150);
    await waitFor('document.querySelector("#reader").matches(".show-controls")', 'Center tap should reveal tools');
    await click('#bookmark');
    await waitFor('document.querySelector("#bookmark").classList.contains("marked")', 'Bookmark not saved');
    await click('#realbook-toggle');
    await waitFor(page + '?.clientHeight < innerHeight * .85 && document.querySelector(".epub-container")?.scrollLeft > 0',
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
    assert.equal(await evaluate('window.orientationRequests'), 0, '3D must respect device orientation');
    assert.deepEqual(consoleErrors, []);
    console.log('PASS tap safety, canceled drags, printed Classic and 3D curls, two-page EPUB, bookmark, reflow, saved book mode, reduced motion and swipe');
  } finally {
    await close();
  }
}
run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
