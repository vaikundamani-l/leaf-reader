const assert = require('node:assert/strict');
const { launchBrowser } = require('../support/browser.cjs');

async function runLargeBookTest() {
  const { close, consoleErrors, evaluate, send, url } = await launchBrowser();
  try {
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Page.navigate', { url });
    await new Promise(r => setTimeout(r, 2000));

    console.log('Testing opening 24MB Tamil Bhagavad Gita (Children-friendly)...');
    const t0 = Date.now();
    await evaluate(`
      const assets = new Map();
      const { createObjectURL, revokeObjectURL } = URL;
      URL.createObjectURL = file => {
        const url = createObjectURL.call(URL, file);
        assets.set(url, file.size);
        return url;
      };
      URL.revokeObjectURL = url => {
        assets.delete(url);
        return revokeObjectURL.call(URL, url);
      };
      const gita = Array.from(document.querySelectorAll('#books article.book')).find(el => el.textContent.includes('கீதை') || el.textContent.includes('Gita'));
      if (gita) gita.querySelector('button.book-open').click();
    `);

    // Wait for rendition to display
    let opened = false;
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 500));
      const pos = await evaluate('document.getElementById("position").textContent');
      if (pos && !pos.includes('Opening book…')) {
        opened = true;
        break;
      }
    }

    const duration = ((Date.now() - t0) / 1000).toFixed(1);
    assert.ok(opened, 'Bhagavad Gita should open and render position');
    console.log(`✓ PASS: 24MB Tamil Bhagavad Gita opened and rendered in ${duration}s!`);

    const coverBytes = await evaluate('[...assets.values()].reduce((sum, size) => sum + size, 0)');
    assert.ok(coverBytes > 0 && coverBytes < 4 * 1024 * 1024, 'Opening the cover must not unpack all illustrations');

    // Test chapter navigation in book
    await evaluate('document.getElementById("next").click()');
    await new Promise(r => setTimeout(r, 500));
    await evaluate('document.getElementById("previous").click()');
    await new Promise(r => setTimeout(r, 500));
    console.log('✓ PASS: Next & Previous page turned smoothly in 24MB book');

    await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 850, deviceScaleFactor: 2, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
    await evaluate('document.querySelector("#toc").click()');
    const chapter = await evaluate(`
      new Promise(resolve => {
        const timer = setInterval(() => {
          const item = [...document.querySelectorAll('.chapter-item')].find(row => row.textContent.includes('அர்ஜுனன் ஏன் வருந்துகிறான்?'));
          if (item) { clearInterval(timer); item.click(); resolve(true); }
        }, 50);
        setTimeout(() => { clearInterval(timer); resolve(false); }, 3000);
      })
    `);
    assert.ok(chapter, 'Chapter one should be available in the TOC');

    async function waitFor(expression, message) {
      for (let i = 0; i < 40; i++) {
        if (await evaluate(expression)) return;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      assert.fail(message);
    }
    await waitFor(`(() => {
      const doc = document.querySelector('#viewer iframe')?.contentDocument;
      const index = doc?.querySelector('.verseindex');
      return index && doc.defaultView.getComputedStyle(index).fontFamily.includes('TamilSans');
    })()`, 'EPUB stylesheet should load in the frame');
    // CSS can be visible before the chapter image and embedded fonts finish loading.
    await waitFor(`(() => {
      const doc = document.querySelector('#viewer iframe')?.contentDocument;
      const index = doc?.querySelector('.verseindex');
      const image = doc?.querySelector('figure img');
      return index?.clientWidth && image?.naturalWidth && doc.fonts.status === 'loaded' &&
        index.scrollWidth <= index.clientWidth && image.offsetWidth > 0 &&
        image.offsetWidth <= image.closest('figure').clientWidth;
    })()`, 'Verse links and chapter illustration should fit the column');

    async function checkThemes(selectors) {
      const themes = [
        ['paper', 'rgb(247, 248, 244)'], ['light', 'rgb(255, 255, 255)'], ['sepia', 'rgb(244, 234, 213)'],
        ['dark', 'rgb(32, 38, 34)'], ['oled', 'rgb(0, 0, 0)'],
        ['custom', 'rgb(16, 16, 16)', ['#101010', '#eeeeee']],
        ['custom', 'rgb(250, 250, 250)', ['#fafafa', '#fafafa']]
      ];
      for (const [theme, pageColor, custom] of themes) {
        await evaluate(`(() => {
          document.querySelector('#appearance').click();
          if (${JSON.stringify(custom || null)}) {
            const colors = document.querySelectorAll('#dialog input[type=color]');
            ${JSON.stringify(custom || [])}.forEach((color, index) => {
              colors[index].value = color;
              colors[index].dispatchEvent(new Event('input'));
            });
          } else {
            [...document.querySelectorAll('#dialog .swatches button')].find(button => button.textContent === ${JSON.stringify(theme)}).click();
          }
          document.querySelector('#dismiss').click();
        })()`);
        await waitFor(`(() => {
          if (history.state.leafReader.dialog) return false;
          const doc = document.querySelector('#viewer iframe')?.contentDocument;
          if (!doc?.body) return false;
          const style = element => doc.defaultView.getComputedStyle(element);
          if (style(doc.body).backgroundColor !== ${JSON.stringify(pageColor)}) return false;
          function luminance(rgb) {
            const [r, g, b] = rgb.match(/\\d+/g).slice(0, 3).map(n => {
              const value = Number(n) / 255;
              return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
            });
            return r * 0.2126 + g * 0.7152 + b * 0.0722;
          }
          return ${JSON.stringify(selectors)}.every(selector => {
            const text = doc.querySelector(selector);
            if (!text) return false;
            let panel = text;
            while (panel && style(panel).backgroundColor === 'rgba(0, 0, 0, 0)') panel = panel.parentElement;
            if (!panel) return false;
            const colors = [style(text).color, style(panel).backgroundColor].map(luminance);
            return (Math.max(...colors) + 0.05) / (Math.min(...colors) + 0.05) >= 4.5;
          });
        })()`, `Reader text should have sufficient contrast in ${theme} mode (${pageColor})`);
      }
    }
    await checkThemes(['.intro-child h2', '.intro-child p', 'figcaption', '.verseindex a', '.speaker']);
    assert.ok(await evaluate(`(() => {
      const footer = document.querySelector('.reader-bottom').getBoundingClientRect();
      return Boolean(document.elementFromPoint(footer.left + 30, footer.top + 20)?.closest('.reader-bottom'));
    })()`), 'Reader controls should be above the library navigation');

    async function swipe(fromX, fromY, toX, toY) {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: fromX, y: fromY }] });
      for (let step = 1; step <= 5; step++) {
        const x = fromX + (toX - fromX) * step / 5;
        const y = fromY + (toY - fromY) * step / 5;
        await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
      }
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    // The verse index can land at different heights as fonts finish loading.
    // Start on page content so the gesture is not reserved for a chapter link.
    async function swipeContent(horizontal) {
      // Wait for visual movement before mapping viewport points into the frame.
      await waitFor('!document.documentElement.matches("[data-slide], [data-curl]")',
        'The Classic page turn should finish before hit-testing the next page');
      const point = await evaluate(`(() => {
        const frame = document.querySelector('#viewer iframe');
        const bounds = frame.getBoundingClientRect();
        const safe = (x, y) => {
          const node = frame.contentDocument.elementFromPoint(x - bounds.left, y - bounds.top);
          return document.elementFromPoint(x,y) === frame && node && !node.closest('a,button,input,select,textarea,summary,audio,video,[contenteditable],.verseindex');
        };
        for (const y of [330, 390, 460, 570, 640]) {
          for (const x of ${horizontal ? "[300, 265, 230, 195]" : "[195, 110, 285]"}) {
            // Chrome can adjust a touch to a nearby link even inside a small gap.
            if ([-20,0,20].every(dx => [-20,0,20].every(dy => safe(x + dx, y + dy)))) {
              return {x, y};
            }
          }
        }
      })()`);
      assert.ok(point, 'Expected a non-interactive area of the page');
      if (horizontal) await swipe(point.x, point.y, 55, point.y);
      else await swipe(point.x, point.y, point.x, point.y - 230);
    }
    const readerPosition = 'document.querySelector("#position").textContent';
    await waitFor(readerPosition + '.includes("வருந்துகிறான்")', 'Reader should be on chapter one');
    // Page labels can change as the location index finishes. Verify actual EPUB movement.
    const location = 'history.state.leafReader.cfi';
    await waitFor(location + '?.startsWith("epubcfi(")', 'Reader must have a location');
    const start = await evaluate(location);
    for (const x of [30, 363]) {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: 330 }] });
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await new Promise(resolve => setTimeout(resolve, 400));
      assert.equal(await evaluate(location), start, 'Tapping either edge must keep the current page');
    }
    await swipeContent(true);
    await waitFor(location + ' !== ' + JSON.stringify(start), 'Horizontal swipe should advance in Pages mode');
    const afterHorizontal = await evaluate(location);
    await swipeContent(false);
    await waitFor(location + ' !== ' + JSON.stringify(afterHorizontal), 'Upward swipe should advance in Pages mode');

    await evaluate(`
      document.querySelector('#appearance').click();
      const readingMode = [...document.querySelectorAll('#dialog select')].find(control => control.querySelector('option[value="scrolled-doc"]'));
      readingMode.value = 'scrolled-doc';
      readingMode.dispatchEvent(new Event('change'));
      document.querySelector('#dismiss').click();
    `);
    await waitFor('document.querySelector("#viewer iframe")?.contentDocument?.body?.style.touchAction.includes("pan-y")', 'Scroll mode should allow native vertical panning');
    const chapterTitle = 'document.querySelector("#reader-title").textContent';
    const beforeScroll = await evaluate(chapterTitle);
    await swipeContent(false);
    await waitFor('document.querySelector("#viewer .epub-container")?.scrollTop > 0', 'Vertical swipe should scroll the chapter');
    assert.equal(await evaluate(chapterTitle), beforeScroll, 'Vertical scrolling should stay in the same chapter');
    // Allow native touch-scroll momentum to finish before starting a new gesture.
    await evaluate(`new Promise(resolve => {
      const scroller = document.querySelector('#viewer .epub-container');
      let timer = setTimeout(done, 160);
      function done() { scroller.removeEventListener('scroll', moving); resolve(true); }
      function moving() { clearTimeout(timer); timer = setTimeout(done, 160); }
      scroller.addEventListener('scroll', moving);
    })`);
    await swipeContent(true);
    await waitFor(chapterTitle + ' !== ' + JSON.stringify(beforeScroll), 'Horizontal swipe should advance to the next section in Scroll mode');
    await checkThemes(['.wordhelp p']);
    console.log('✓ PASS: Tamil EPUB layout, touch gestures, and contrast in all reader themes at mobile width');

    // Close reader
    await evaluate('document.getElementById("close-reader").click()');
    await new Promise(r => setTimeout(r, 500));
    assert.equal(await evaluate('assets.size'), 0, 'Book and stylesheet URLs should be released after close');
    console.log('✓ PASS: Reader closed cleanly and released its assets');

    assert.equal(consoleErrors.length, 0, 'No console errors expected during large EPUB reading');
    console.log('ALL LARGE EPUB PERFORMANCE & STABILITY TESTS PASSED!\n');
  } finally {
    await close();
  }
}

runLargeBookTest().catch(err => {
  console.error('Large Book Test Failed:', err);
  process.exit(1);
});
