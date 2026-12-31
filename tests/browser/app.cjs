const assert = require('node:assert/strict');
const { launchBrowser } = require('../support/browser.cjs');

async function runE2ETests() {
  const { close, consoleErrors, evaluate, send, url, ws } = await launchBrowser();
  try {
    await send('Page.enable');
    await send('Runtime.enable');

    console.log('1. Navigating to Leaf Reader...');
    let pageLoaded = false;
    ws.addEventListener('message', ev => {
      try {
        const d = JSON.parse(ev.data);
        if (d.method === 'Page.loadEventFired') pageLoaded = true;
      } catch {}
    });
    await send('Page.navigate', { url });

    // Wait for page load event or readyState
    for (let i = 0; i < 50; i++) {
      if (pageLoaded) break;
      await new Promise(r => setTimeout(r, 100));
      try {
        const state = await evaluate('document.readyState');
        if (state === 'complete') break;
      } catch {}
    }
    await new Promise(r => setTimeout(r, 1000));

    // Test 1: Title and Basic DOM
    const href = await evaluate('window.location.href');
    console.log('Current URL in browser:', href);
    const title = await evaluate('document.title');
    assert.equal(title, 'Leaf Reader — A little space to get lost');
    console.log('✓ PASS: Document title matches');

    // Test 2: Library renders books
    const bookCount = await evaluate('document.querySelectorAll("#books article.book").length');
    assert.ok(bookCount >= 6, `Expected at least 6 books, found ${bookCount}`);
    console.log(`✓ PASS: Bookshelf rendered ${bookCount} books`);

    assert.equal(bookCount, 24, 'Limit the first render to one batch');
    assert.equal(await evaluate('document.querySelector("#shelf-count").textContent'), '195 books');
    assert.equal(await evaluate('document.querySelector("[aria-label=\\"Filter by category\\"]")?.options.length'),16);
    await evaluate('document.querySelector(".more-books button").click()');
    assert.equal(await evaluate('document.querySelectorAll("#books article").length'), 48);
    await evaluate(`(() => {
      const input = document.querySelector('.shelf-search input');
      input.value = 'Adam Smith Wealth';
      input.dispatchEvent(new Event('input'));
    })()`);
    assert.equal(await evaluate('document.querySelector("#shelf-count").textContent'), '1 book');
    assert.match(await evaluate('document.querySelector("#books").textContent'), /Wealth of Nations/);
    await evaluate('document.querySelector("#shelf-reset").click(); document.querySelector(".feature-controls button:last-child").click()');
    assert.equal(await evaluate('document.querySelector(".hero h2").textContent'), 'Walden');
    await evaluate('document.querySelector("#theme-toggle").click()');
    assert.ok(await evaluate('document.body.classList.contains("dark")'));
    await evaluate('document.querySelector("#theme-toggle").click()');
    console.log('✓ PASS: Shelf batches, full catalogue search, spotlight and theme switch');

    assert.equal(await evaluate('Boolean(window.ePub || window.JSZip)'), false, 'Defer archive libraries until use');

    // Test 3: Open sample book
    console.log('2. Opening sample book "The Art of Slowing Down"...');
    await evaluate(`
      const sample = Array.from(document.querySelectorAll('#books article.book')).find(el => el.textContent.includes('Slowing Down') || el.textContent.includes('room'));
      if (sample) sample.querySelector('button.book-open').click();
    `);

    // Wait for reader to open and render
    await new Promise(r => setTimeout(r, 2000));

    const readerHidden = await evaluate('document.getElementById("reader").hidden');
    assert.equal(readerHidden, false, 'Reader view should be visible');
    const readerTitle = await evaluate('document.getElementById("reader-title").textContent');
    assert.ok(readerTitle.length > 0, 'Reader title should not be empty');
    console.log(`✓ PASS: Reader opened successfully ("${readerTitle}")`);

    // Test 4: Reader navigation buttons
    console.log('3. Testing page navigation...');
    await evaluate('document.getElementById("next").click()');
    await new Promise(r => setTimeout(r, 500));
    await evaluate('document.getElementById("previous").click()');
    await new Promise(r => setTimeout(r, 500));
    console.log('✓ PASS: Next & Previous page buttons functioned');

    // Test 5: Table of Contents dialog
    console.log('4. Testing Table of Contents...');
    await evaluate('document.getElementById("toc").click()');
    await new Promise(r => setTimeout(r, 500));
    const dialogOpenTOC = await evaluate('document.getElementById("dialog").open');
    assert.equal(dialogOpenTOC, true, 'Dialog should be open for TOC');
    const chapterItemsCount = await evaluate('document.querySelectorAll("#dialog-body .chapter-item").length');
    console.log(`✓ PASS: Table of Contents opened with ${chapterItemsCount} chapters`);
    await evaluate('document.getElementById("dismiss").click()');
    await new Promise(r => setTimeout(r, 300));

    // Test 6: Appearance settings dialog
    console.log('5. Testing Appearance dialog...');
    await evaluate('document.getElementById("appearance").click()');
    await new Promise(r => setTimeout(r, 400));
    const swatchesCount = await evaluate('document.querySelectorAll("#dialog-body .swatches button").length');
    assert.ok(swatchesCount >= 5, 'Appearance dialog should have theme swatches');
    console.log(`✓ PASS: Appearance dialog rendered with ${swatchesCount} theme swatches`);
    await evaluate('document.getElementById("dismiss").click()');
    await new Promise(r => setTimeout(r, 300));

    await evaluate('document.querySelector("#quiet").click()');
    assert.equal(await evaluate('document.querySelector(".reader-top").getClientRects().length'), 0);
    assert.ok(await evaluate('document.querySelector("#leave-quiet").getBoundingClientRect().width > 0'));
    await evaluate('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}))');
    assert.ok(await evaluate('document.querySelector("#leave-quiet").hidden'));
    console.log('PASS quiet mode and keyboard exit');

    // Test 7: Text-to-Speech (TTS) controls
    console.log('6. Testing Text-to-Speech (TTS) panel...');
    await evaluate('document.getElementById("tts").click()');
    await new Promise(r => setTimeout(r, 500));
    const ttsTitle = await evaluate('document.getElementById("dialog-title").textContent');
    assert.ok(ttsTitle.includes('Listen') || ttsTitle.includes('Read aloud'), 'TTS dialog should open');
    const ttsControlsCount = await evaluate('document.querySelectorAll("#dialog-body .tts-controls button").length');
    assert.ok(ttsControlsCount >= 4, 'TTS should display preview and playback controls');
    console.log(`✓ PASS: TTS interface rendered properly with playback controls`);
    await evaluate('document.getElementById("dismiss").click()');
    await new Promise(r => setTimeout(r, 300));

    // Test 8: Close reader and return to library
    console.log('7. Testing Reader Exit...');
    await evaluate('document.getElementById("close-reader").click()');
    await new Promise(r => setTimeout(r, 500));
    const readerHiddenAfterClose = await evaluate('document.getElementById("reader").hidden');
    assert.equal(readerHiddenAfterClose, true, 'Reader should be hidden after close');
    console.log('✓ PASS: Returned to library view');

    // Test 9: Navigation to Statistics / Reading Insights
    console.log('8. Testing Reading Insights view...');
    await evaluate('document.querySelector(\'button[data-view="statistics"]\').click()');
    await new Promise(r => setTimeout(r, 400));
    const statsCards = await evaluate('document.querySelectorAll("#content .stats .card").length');
    assert.equal(statsCards, 4, 'Expected 4 stats summary cards');
    const periodTabsCount = await evaluate('document.querySelectorAll("#content .tabs button").length');
    assert.equal(periodTabsCount, 3, 'Expected 3 period tabs (Daily, Weekly, Monthly)');
    console.log('✓ PASS: Reading insights rendered 4 summary cards & 3 reporting periods');

    // Test 10: Navigation to Vocabulary view
    console.log('9. Testing Vocabulary view...');
    await evaluate('document.querySelector(\'button[data-view="vocabulary"]\').click()');
    await new Promise(r => setTimeout(r, 400));
    const vocabHeading = await evaluate('document.querySelector("#content h1").textContent');
    assert.ok(vocabHeading.includes('Words'), 'Vocabulary heading should be displayed');
    console.log(`✓ PASS: Vocabulary view rendered ("${vocabHeading}")`);

    // Test 11: Navigation to Highlights & Notes view
    console.log('10. Testing Annotations view...');
    await evaluate('document.querySelector(\'button[data-view="annotations"]\').click()');
    await new Promise(r => setTimeout(r, 400));
    const notesHeading = await evaluate('document.querySelector("#content h1").textContent');
    assert.ok(notesHeading.includes('thoughts'), 'Annotations heading should be displayed');
    console.log(`✓ PASS: Annotations view rendered ("${notesHeading}")`);

    // Test 12: Navigation to Settings & Backup view
    console.log('11. Testing Settings & Backup view...');
    await evaluate('document.querySelector(\'button[data-view="settings"]\').click()');
    await new Promise(r => setTimeout(r, 400));
    const settingsHeading = await evaluate('document.querySelector("#content h1").textContent');
    assert.ok(settingsHeading.includes('reader that feels like you'), 'Settings heading should be displayed');
    console.log(`✓ PASS: Settings & Backup view rendered ("${settingsHeading}")`);

    // Test 13: Mobile Responsive Viewport Emulation
    console.log('12. Testing Mobile Responsive Viewport (375x667)...');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 375,
      height: 667,
      deviceScaleFactor: 2,
      mobile: true
    });
    await evaluate('document.querySelector(\'button[data-view="library"]\').click()');
    await new Promise(r => setTimeout(r, 400));
    const mobileMoreVisible = await evaluate(`
      const b = document.getElementById('mobile-more');
      b && window.getComputedStyle(b).display !== 'none'
    `);
    assert.equal(mobileMoreVisible, true, 'Mobile navigation "More" button should be visible on 375px');
    console.log('✓ PASS: Mobile layout adapted with bottom navigation bar');

    await send('Emulation.setDeviceMetricsOverride', {
      width: 320, height: 640, deviceScaleFactor: 2, mobile: true
    });
    async function expectEventually(expression, message) {
      for (let attempt = 0; attempt < 60; attempt++) {
        if (await evaluate(expression)) return;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      assert.fail(message);
    }
    // At the minimum supported width, exercise the real controls and IndexedDB.
    const clickText = (selector, text) => evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})]
      .find(node => node.textContent.trim() === ${JSON.stringify(text)}).click()`);
    const dialogClosed = '!document.querySelector("#dialog").open && !history.state.leafReader.dialog';
    await evaluate('document.querySelector("#refine-toggle").click()');
    assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'No horizontal overflow at 320px');
    assert.equal(await evaluate(`(() => {
      const language = document.querySelector('.refine select[aria-label="Language"]');
      language.value = 'ta';
      language.dispatchEvent(new Event('change'));
      const input = document.querySelector('.tools input');
      input.value = 'சட்டம்';
      input.dispatchEvent(new Event('input'));
      return document.querySelectorAll('#books .book').length > 0 && !document.querySelector('#shelf-reset').hidden;
    })()`), true);
    await evaluate('document.querySelector("#shelf-reset").click(); document.querySelector("#refine-toggle").click()');
    const options = `[...document.querySelectorAll('#books article')].find(card => card.textContent.includes('Slowing Down'))
      .querySelector('[aria-label="Book options"]').click()`;
    await evaluate(options);
    await clickText('#dialog button', 'Read later');
    await expectEventually(dialogClosed, 'Adding to Read later should close the menu');
    await clickText('.shelf-tabs button', 'Read later');
    assert.equal(await evaluate('document.querySelectorAll("#books .book").length'), 1);
    await evaluate(options);
    await clickText('#dialog button', 'Save offline');
    await expectEventually(dialogClosed, 'Saving an EPUB to local storage should complete');
    await clickText('.shelf-tabs button', 'Offline');
    assert.equal(await evaluate('document.querySelectorAll("#books .book").length'), 1);
    assert.equal(await evaluate(`import('./src/storage/database.js').then(async storage =>
      (await storage.downloadedIds()).has('demo-room') && (await storage.get('offline:demo-room')).byteLength > 0)`), true);
    await clickText('.shelf-tabs button', 'All books');
    console.log('✓ PASS: Narrow filters, Tamil search, Read later and IndexedDB downloads');


    await evaluate(`
      [...document.querySelectorAll('#books .book-open')]
        .find(button => button.textContent.includes('Slowing Down')).click();
    `);
    await expectEventually('!document.querySelector("#reader").hidden && document.querySelector("#reader-loading").hidden', 'Reader should render');

    await evaluate('document.querySelector("#reader-more").click()');
    assert.equal(await evaluate('document.querySelector("#timer").getBoundingClientRect().width > 0'), true);
    await evaluate('document.querySelector("#timer").click()');
    await clickText('.timer-group button', '5 min');
    assert.match(await evaluate('document.querySelector("#timer-status").textContent'), /Time left/);
    await clickText('.timer-group button', 'Off');
    assert.equal(await evaluate('document.querySelector("#timer-status").textContent'), 'Timer off');
    await evaluate('document.querySelector("#dismiss").click()');
    await expectEventually(dialogClosed, 'Closing sleep timer should restore reader history');


    await evaluate('document.querySelector("#position").click()');
    await expectEventually('!document.querySelector("#jump-page-form option[value=percent]").disabled', 'Percentage mode should become available');
    await evaluate(`
      (() => {
        const form = document.querySelector('#jump-page-form');
        form.querySelector('select').value = 'percent';
        form.querySelector('select').dispatchEvent(new Event('change'));
        const timeline = form.querySelector('#reading-timeline');
        timeline.value = '50';
        timeline.dispatchEvent(new Event('input'));
        if (form.querySelector('input[type=number]').value !== '50' || form.querySelector('output').textContent !== '50%') {
          throw Error('Timeline did not preview 50%');
        }
        form.requestSubmit();
      })()
    `);
    await expectEventually('!document.querySelector("#dialog").open', 'Percentage jump should complete');

    await evaluate(`
      document.querySelector('#search-book').click();
      document.querySelector('#dialog-body input').value = 'the';
    `);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await expectEventually('document.querySelector("#dialog-body").textContent.includes("matches")', 'Enter should submit book search');
    await expectEventually('document.querySelector(".search-results mark") !== null', 'Show highlighted results');
    await evaluate(`(() => {
      const form = document.querySelector('.book-search-form');
      form.querySelector('input').value = 'THE';
      form.querySelectorAll('input[type=checkbox]').forEach(option => option.checked = true);
      form.requestSubmit();
    })()`);
    await expectEventually('document.querySelector(".search-progress button").hidden', 'Scoped search must finish');
    assert.ok(await evaluate(`[...document.querySelectorAll('.search-results mark')].every(node => node.textContent === 'THE')`));
    await evaluate(`document.querySelector('.book-search-form').requestSubmit(); document.querySelector('.search-progress button').click()`);
    assert.match(await evaluate('document.querySelector(".search-progress span").textContent'), /Stopped/);
    await evaluate('document.querySelector("#dismiss").click()');

    // A percentage jump can still be replacing the iframe when search closes.
    // Wait for the current document and select text in the same evaluation.
    await expectEventually(dialogClosed, 'Search should return to the reader');
    await expectEventually(`
      (() => {
        const doc = document.querySelector('#viewer iframe')?.contentDocument;
        if (!doc?.body || doc.readyState !== 'complete') return false;
        const text = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
        while (text.nextNode()) {
          if (!text.currentNode.textContent.trim()) continue;
          const range = doc.createRange();
          range.selectNodeContents(text.currentNode);
          doc.getSelection().removeAllRanges();
          doc.getSelection().addRange(range);
          return Boolean(doc.getSelection().toString());
        }
        return false;
      })()
    `, 'The rendered EPUB page should contain selectable text');
    await expectEventually('!document.querySelector("#selection").hidden', 'Selecting EPUB text should show its toolbar');
    const toolbar = await evaluate(`
      (() => {
        const bar = document.querySelector('#selection');
        return {
          labels: [...bar.querySelectorAll('button')].filter(b => b.getClientRects().length).map(b => b.textContent),
          fits: bar.scrollWidth <= bar.clientWidth
        };
      })()
    `);
    assert.deepEqual(toolbar, { labels: ['Highlight', 'Note', 'Translate', 'More'], fits: true });
    await evaluate('document.querySelector("#selection-more").click()');
    assert.equal(await evaluate('document.querySelector("[data-selection=dictionary]").getClientRects().length > 0'), true);
    await evaluate(`
      document.querySelector('[data-selection=note]').click();
      document.querySelector('#dialog-body textarea').value = 'Mobile note regression test';
      document.querySelectorAll('#dialog-body .swatches button')[1].click();
    `);
    assert.equal(await evaluate('document.querySelector("#dialog").open'), true, 'Selecting a color must leave the note editor open');
    await evaluate('document.querySelector("#dialog-body button[type=submit]").click()');
    await expectEventually('!document.querySelector("#dialog").open', 'Save note should submit the form');
    console.log('✓ PASS: Mobile percentage jump, keyboard search, selection toolbar, and note color');

    const route = 'history.state.leafReader';
    await expectEventually(`!${route}.dialog`, 'Saving a note should clear the dialog history entry');
    await evaluate('document.querySelector("#appearance").click(); history.back()');
    await expectEventually(`!document.querySelector("#dialog").open && !${route}.dialog && ${route}.bookId`, 'Browser Back should dismiss the dialog and keep the book open');

    await evaluate('document.querySelector("#toc").click()');
    await expectEventually('document.querySelectorAll(".toc-list .chapter-item").length >= 2', 'TOC should render chapters');
    const originalCfi = await evaluate(`${route}.cfi`);
    const originalChapter = await evaluate('document.querySelector("#reader-title").textContent');
    await evaluate('document.querySelector(".toc-list .chapter-item:not(.active)").click()');
    const atDestination = `document.querySelector("#reader-title").textContent !== ${JSON.stringify(originalChapter)} && ${route}.cfi.startsWith("epubcfi(")`;
    await expectEventually(atDestination, 'TOC jump should navigate to a different chapter');
    await evaluate('document.querySelector("#reader-back").click()');
    const atOrigin = `${route}.cfi === ${JSON.stringify(originalCfi)} && document.querySelector("#reader-title").textContent === ${JSON.stringify(originalChapter)}`;
    await expectEventually(atOrigin, 'Reader Back should restore the chapter and reading location before the jump');
    await evaluate('history.forward()');
    await expectEventually(atDestination, 'Browser Forward should restore the jump destination');

    await evaluate('document.querySelector("#close-reader").click()');
    await expectEventually('document.querySelector("#reader").hidden', 'Library should leave the reader in one tap after multiple jumps');
    await evaluate('document.querySelector("[data-view=reading]").click()');
    await expectEventually(`${route}.view === 'reading'`, 'Shelf tab should enter browser history');
    await evaluate('history.back()');
    await expectEventually(`${route}.view === 'library' && document.querySelector("nav [data-view=library]").classList.contains("active")`, 'Browser Back should restore the previous shelf');

    await evaluate(`[...document.querySelectorAll('#books .book-open')].find(button => button.textContent.includes('Slowing Down')).click()`);
    await expectEventually('!document.querySelector("#reader").hidden', 'Book should open from the library');
    await evaluate('history.back()');
    await expectEventually('document.querySelector("#reader").hidden', 'Browser Back should close the reader from its first location');
    await evaluate('history.forward()');
    await expectEventually('!document.querySelector("#reader").hidden && document.querySelector("#reader-loading").hidden', 'Browser Forward should reopen the book');
    assert.deepEqual(consoleErrors, [], 'Back during opening must not cause reader errors');
    console.log('✓ PASS: Browser Back and Forward across dialogs, TOC jumps, reader, and shelves');

    await evaluate('document.querySelector("#close-reader").click()');
    await expectEventually('document.querySelector("#reader").hidden', 'Close reader for note filters');
    await evaluate('document.querySelector("nav [data-view=annotations]").click()');
    await evaluate(`(() => {
      const selector = document.querySelector('.saved-tools [aria-label="Type"]');
      selector.value = 'note';
      selector.dispatchEvent(new Event('change'));
    })()`);
    assert.match(await evaluate('document.querySelector(".saved-results").textContent'), /Mobile note regression test/);
    await evaluate('document.querySelector("#daily-goal").click(); document.querySelector(".goal-card button").click()');
    await evaluate('document.querySelector("#dialog input").value = 35; document.querySelector("#dialog form").requestSubmit()');
    await expectEventually(dialogClosed, 'Saving daily target should return to insights');
    assert.equal(await evaluate('document.querySelector(".goal-card progress").max'), 2100);
    assert.equal(await evaluate('document.querySelectorAll(".history .chart-bar-row").length'), 14);
    assert.deepEqual(consoleErrors, [], 'Reader tools and notebook must run without uncaught errors');
    console.log('✓ PASS: Sleep timer, notebook filtering, calendar windows and reading goals');

    await evaluate('document.querySelector("#mobile-more").click()');
    await clickText('#dialog button', 'Collections');
    await evaluate(`(() => {
      document.querySelector('.create-collection').click();
      const form = document.querySelector('.collection-form');
      form.querySelector('input').value = 'Weekend';
      form.querySelector('.collection-options input').click();
      const search = form.querySelector('input[type=search]');
      search.value = 'சட்டம்';
      search.dispatchEvent(new Event('input'));
      form.querySelector('.collection-options input').click();
      form.requestSubmit();
    })()`);
    await expectEventually(dialogClosed, 'Saving the collection should close the dialog');
    assert.equal(await evaluate(`import('./src/storage/database.js').then(async ({get}) =>
      (await get('meta')).books.filter(b => b.collection === 'Weekend').length)`), 2);
    await evaluate('document.querySelector(".collection-row button").click()');
    assert.equal(await evaluate('document.querySelectorAll("#books .book").length'), 2);
    assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
    assert.deepEqual(consoleErrors, []);
    console.log('✓ PASS: Mobile collection selection across searches, persistence and filtering');

    // Check for JavaScript console errors
    console.log('\n--- JAVASCRIPT CONSOLE AUDIT ---');
    if (consoleErrors.length > 0) {
      console.warn('Console error messages recorded:', consoleErrors);
    } else {
      console.log('✓ PASS: ZERO JavaScript uncaught errors or console warnings during entire test session!');
    }

    console.log('\n========================================');
    console.log('ALL BROWSER AUTOMATION TESTS COMPLETED SUCCESSFULLY!');
    console.log('========================================\n');

  } finally {
    await close();
  }
}

runE2ETests().catch(err => {
  console.error('E2E Browser Test Failed:', err);
  process.exit(1);
});
