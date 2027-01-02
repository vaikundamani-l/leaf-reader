const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { launchBrowser } = require('../support/browser.cjs');

async function run() {
  const { evaluate, send, close, url, consoleErrors } = await launchBrowser();
  const doc = 'document.querySelector("#viewer iframe")?.contentDocument';
  const click = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  async function wait(condition) {
    for (let i = 0; i < 120; i++) {
      if (await evaluate(condition)) return;
      await delay(70);
    }
    throw Error(condition + ' timed out ' + await evaluate('document.querySelector("#dialog").innerText'));
  }
  async function save(name, html) {
    await click('#import');
    await click('#choose-web');
    await evaluate(`(() => {
      const form = document.querySelector('.web-import');
      form.querySelector('input[type=url]').value = "https://stories.example.com/" + ${JSON.stringify(name)};
      const address = form.querySelector('input[type=url]');
      const relay = form.querySelector('input[type=checkbox]');
      address.dispatchEvent(new Event('input'));
      const original = address.value;
      relay.checked = true;
      address.value = 'https://another.example.org/story';
      address.dispatchEvent(new Event('input'));
      if (relay.checked) throw Error('Relay choice should stay with the original site');
      address.value = original;
      address.dispatchEvent(new Event('input'));
      const files = new DataTransfer();
      files.items.add(new File([${JSON.stringify(html)}], "story.html", { type: "text/html" }));
      form.querySelector('input[type=file]').files = files.files;
      form.querySelectorAll('input[type=checkbox]').forEach(input => input.checked = false);
      form.requestSubmit();
    })()`);
    await wait(doc + '?.querySelector("h1") && document.querySelector("#reader-loading").hidden');
    await delay(280);
  }
  try {
    await send('Runtime.enable');
    await send('Page.navigate', { url });
    await wait('!!document.querySelector("#choose-web")');
    assert.ok(await evaluate(`(async () => {
      const { publicUrl } = await import('./src/web/fetch.js');
      return ['file:///book', 'javascript:void(0)', 'https://127.0.0.1', 'https://localhost',
        'https://name:pass@example.org/'].every(link => !publicUrl(link));
    })()`));
    await save('two', '<article><h1>Second story</h1><p>This is the second story on the reading shelf.</p></article>');
    await click('#close-reader');
    await wait('document.querySelector("#reader").hidden');
    await save('one', '<nav><a href="/two">Next story</a></nav><main><h1>First &amp; last</h1>' +
      '<p onclick="window.bad=true">தமிழ் கதைகள். Text stays here for offline reading.</p>' +
      '<script>window.bad = true</script><form>Form content</form><a href="javascript:void(0)">Blocked</a>' +
      '<div class="ads">Advertising</div><iframe></iframe></main>');
    const plain = await evaluate(doc + '.body.innerText');
    assert.ok(plain.includes('தமிழ் கதைகள்') && !plain.includes('Advertising') && !plain.includes('Form content'));
    assert.ok(await evaluate('!' + doc + '.querySelector("script,iframe,form,[onclick],a[href^=javascript]")'));
    await evaluate(doc + '.querySelector(\'a[href="explore.xhtml"]\').click()');
    await wait(doc + '?.body?.innerText.includes("Next story") && history.state.leafReader.depth === 2');
    await delay(250);
    const previous = await evaluate('history.state.leafReader.cfi');
    await evaluate(doc + '.querySelector("a").click()');
    await wait(doc + '?.body?.innerText.includes("Second story") && history.state.leafReader.depth === 3');
    await click('#reader-back');
    await wait(doc + '?.body?.innerText.includes("Next story")');
    await delay(300);
    assert.equal(await evaluate('history.state.leafReader.cfi'), previous);
    await click('#close-reader');
    await wait('document.querySelector("#reader").hidden');
    assert.equal(await evaluate(`(async () => (await (await import('./src/storage/database.js')).get('meta'))
      .books.filter(book => book.sourceUrl).length)()`), 2);
    // A saved article is an ordinary EPUB. Its archive and URL should both
    // disappear from unencrypted storage when moved into Private Library.
    const privateCheck = await evaluate(`(async () => {
      const { loadLibrary } = await import('./src/storage/library.js');
      const { unlock } = await import('./src/storage/vault.js');
      const { get } = await import('./src/storage/database.js');
      const { exportBackup } = await import('./src/storage/backup.js');
      const { createReopenCache } = await import('./src/reader/reopen.js');
      const store = await loadLibrary();
      const stale = await loadLibrary();
      store.reopen = createReopenCache();
      const book = store.books.find(b => b.sourceUrl?.endsWith('/one'));
      store.vocabulary.push({ id: 'word', book: book.title, word: 'private-word', definition: 'example' });
      const vault = await unlock('a sufficiently long test password', true);
      await vault.transfer(store, book, true);
      let blocked = false;
      try { await stale.save(); } catch { blocked = true; }
      const meta = JSON.stringify(await get('meta'));
      const blob = await exportBackup(store, new JSZip());
      const backup = await JSZip.loadAsync(await blob.arrayBuffer());
      const archive = await get(vault.data.books[0].slot);
      const encrypted = await get('private:index');
      const visible = await backup.file('leaf.json').async('string');
      const matches = [blocked, !await get(book.id), !meta.includes(book.id), !meta.includes(book.sourceUrl),
        !visible.includes('private-word'), !visible.includes(book.sourceUrl), !backup.file('books/' + book.id + '.epub'),
        !new TextDecoder().decode(archive.bytes).includes('First &amp; last'),
        !new TextDecoder().decode(encrypted.bytes).includes(book.sourceUrl)];
      const reopened = await unlock('a sufficiently long test password', false);
      const original = await JSZip.loadAsync(await reopened.read(reopened.data.books[0]));
      matches.push((await original.file('read.xhtml').async('string')).includes('தமிழ் கதைகள்'));
      return matches;
    })()`);
    assert.ok(privateCheck.every(Boolean), JSON.stringify(privateCheck));
    assert.deepEqual(consoleErrors, []);
    console.log('PASS saved web articles, Tamil, sanitized links, Explore, linked story and Back');
  } finally { await close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
