const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { setTimeout: delay } = require('node:timers/promises');
const { launchBrowser } = require('../support/browser.cjs');
const { buildRealBook } = require('../../scripts/build-realbook.cjs');

async function run() {
  const url = pathToFileURL(buildRealBook()).href;
  const { close, send, evaluate, consoleErrors } = await launchBrowser({ windowSize: '390,844' });
  try {
    await send('Page.enable');
    await send('Runtime.enable');
    const title = 'document.querySelector("article h1")?.textContent';
    async function expectTitle(expected) {
      for (let i = 0; i < 100; i++) {
        if (await evaluate(title) === expected) return;
        await delay(50);
      }
      assert.equal(await evaluate(title), expected);
    }
    const click = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
    if (await evaluate('!!document.createElement("canvas").getContext("webgl2")')) {
      await send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
      });
      await send('Page.navigate', { url });
      for (let i = 0; i < 200; i++) {
        if (await evaluate('document.querySelector("#open svg") && document.readyState === "complete"')) break;
        await delay(50);
      }
      assert.equal(await evaluate('document.querySelector("#three").disabled'), false,
        'The 3D renderer should start when WebGL 2 is available');
      // A quick tap after a swipe may have pointer events without a click.
      await evaluate(`(() => {
        const opener = document.querySelector('#open');
        const rect = opener.getBoundingClientRect();
        const props = { isPrimary: true, pointerType: 'touch', pointerId: 3,
          clientX: rect.x + rect.width / 2, clientY: rect.y + rect.height / 2 };
        for (const type of ['pointerdown', 'pointerup']) {
          opener.dispatchEvent(new PointerEvent(type, props));
        }
      })()`);
      await delay(250);
      assert.ok(await evaluate('document.querySelector("#open").hidden'));
      assert.ok(await evaluate('!document.querySelector("#panel").open'));
      await click('#next');
      assert.equal(await evaluate('document.querySelector("#contents").textContent'), '03–04 / 16');
      await click('#classic');
      await expectTitle('A map of rain');
      await click('#three');
      await click('#prev');
      await click('#close');
      assert.ok(await evaluate('!document.querySelector("#open").hidden'));
      // With instant opening, the native click must stay on Open and
      // never activate the chapter menu that appears in the same place.
      await send('Emulation.setTouchEmulationEnabled', { enabled: true });
      const center = await evaluate(`(() => {
        const rect = document.querySelector('#open').getBoundingClientRect();
        return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      })()`);
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [center] });
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await delay(350);
      assert.ok(await evaluate('document.querySelector("#open").hidden'));
      assert.ok(await evaluate('!document.querySelector("#panel").open'));
      // Exercise the in-page orientation fallback without fullscreen privileges.
      await click('#classic');
      await send('Emulation.setDeviceMetricsOverride', {
        width: 390, height: 844, deviceScaleFactor: 1, mobile: true,
      });
      await evaluate(`(() => {
        Object.defineProperty(document, 'fullscreenEnabled', { value: false });
        Object.defineProperty(screen.orientation, 'lock', {
          value: async () => { throw Error('Orientation lock denied'); },
        });
      })()`);
      await click('#three');
      await delay(200);
      assert.ok(await evaluate('document.body.matches(".wide.turned")'));
      assert.equal(await evaluate('document.querySelector("#scene").clientWidth'), 844);
      assert.equal(await evaluate('document.querySelector("#scene").clientHeight'), 390);
      for (const [type, y] of [['touchStart', 608], ['touchMove', 402], ['touchMove', 234], ['touchEnd', 0]]) {
        await send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 165, y }] : [] });
      }
      await delay(250);
      assert.equal(await evaluate('document.querySelector("#contents").textContent'), '03–04 / 16');
      await click('#classic');
      await expectTitle('A map of rain');
      assert.ok(await evaluate('!document.body.matches(".wide, .turned")'));
      await send('Emulation.clearDeviceMetricsOverride');
      console.log('PASS landscape fallback, rotated touch input and Classic restoration');
      // The browser helper creates a temporary, empty profile per test.
      await evaluate('localStorage.removeItem("leaf-prototype:quiet-wild:v1")');
      console.log('PASS WebGL startup, reduced motion, both directions and mode switching');
    } else {
      console.log('SKIP 3D rendering because this Chrome instance has no WebGL 2');
    }
    // Exercise the no-GPU path consistently on both desktop and CI.
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(type, ...args) {
          return type === 'webgl2' ? null : get.call(this, type, ...args);
        };`,
    });
    await send('Page.navigate', { url });
    await expectTitle('The blue hour');
    assert.ok(await evaluate('document.querySelector("#three").disabled'));
    assert.ok(await evaluate('document.querySelector("#prev").disabled'));
    await click('#next');
    await expectTitle('A map of rain');
    await click('#contents');
    await click('.chapter:last-child');
    await expectTitle('Homeward');
    assert.ok(await evaluate('document.querySelector("#next").disabled'));
    await click('#prev');
    await expectTitle('A field of stars');
    await send('Page.reload');
    await delay(200);
    await expectTitle('A field of stars');
    assert.equal(await evaluate('document.querySelector("#contents").textContent'), '13–14 / 16');
    assert.deepEqual(consoleErrors, []);
    console.log('PASS offline RealBook build, Classic fallback, navigation boundaries and saved chapter');
  } finally {
    await close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
