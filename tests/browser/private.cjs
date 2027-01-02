const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { launchBrowser } = require('../support/browser.cjs');

async function run() {
  const { evaluate, send, close, url, consoleErrors } = await launchBrowser();
  async function wait(condition) {
    for (let n = 0; n < 100; n++) {
      if (await evaluate(condition)) return;
      await delay(90);
    }
    throw Error(condition + ' timed out. ' + await evaluate('document.querySelector("#dialog").innerText') + consoleErrors);
  }
  const click = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  const card = '[data-book-id="demo-room"]';
  const ready = '!!document.querySelector(".library-actions")';
  const opened = '!!document.querySelector("#viewer iframe")?.contentDocument?.body && document.querySelector("#reader-loading").hidden';
  const password = 'test-passphrase-123';
  const submit = async (value = password) => {
    await wait('!!document.querySelector("#dialog input[type=password]")');
    await evaluate(`document.querySelectorAll("#dialog input").forEach(input=>input.value=${JSON.stringify(value)});
      document.querySelector("#dialog form").requestSubmit()`);
  };
  const regular = () => evaluate('(async()=> (await import("./src/storage/database.js")).get("meta"))()');
  const noTrace = async () => {
    const data = await regular();
    for (const key of ['books','annotations','sessions','vocabulary']) {
      assert.ok(!data[key].some(x => (key === 'books' ? x.id : x.bookId) === 'demo-room'), key);
    }
    assert.ok(!JSON.stringify(data).includes('The Art of Slowing Down'));
    assert.ok(!JSON.stringify(data).includes('demo-room'));
    assert.ok(!await evaluate('document.body.textContent.includes("The Art of Slowing Down")'));
  };
  try {
    await send('Runtime.enable');
    await send('Page.navigate', { url });
    await wait(ready);
    await click(card + ' .book-open');
    await wait(opened);
    await delay(450);
    await click('#bookmark');
    await delay(220);
    await click('#close-reader');
    await wait('document.querySelector("#reader").hidden');
    await click(card + ' [aria-label="Book options"]');
    await evaluate('[...document.querySelectorAll("#dialog button")].find(b=>b.textContent==="Move to Private Library").click()');
    await submit();
    await wait('!document.querySelector("#dialog").open');
    await noTrace();
    await send('Page.reload');
    await delay(400);
    await wait(ready);
    await noTrace();
    await click('.library-actions .open-private');
    await submit('wrong password');
    await wait('document.querySelector("#dialog [role=alert]")?.textContent.includes("Incorrect")');
    await submit();
    await wait('!!document.querySelector(".private-row")');
    await click('.private-row button');
    await wait(opened);
    await wait('document.querySelector("#bookmark").classList.contains("marked")');
    assert.ok(await evaluate('!!history.state.leafReader.privateToken && !history.state.leafReader.bookId'));
    // No network traffic leaves this tab. Hold a simulated dictionary
    // response open until the private session locks.
    await evaluate(`(() => {
      const original = window.fetch;
      window.lookupRequests = 0;
      window.fetch = (url, options) => {
        if (!String(url).startsWith('https://api.dictionaryapi.dev/')) return original(url, options);
        window.lookupRequests++;
        return new Promise((resolve, reject) => {
          options.signal.addEventListener('abort', () => {
            window.lookupCanceled = true;
            reject(options.signal.reason);
          });
        });
      };
      const doc = document.querySelector('#viewer iframe').contentDocument;
      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const word = node.data.match(/[A-Za-z]{3,}/);
        if (word) {
          doc.getSelection().setBaseAndExtent(node, word.index, node, word.index + word[0].length);
          break;
        }
      }
    })()`);
    await wait('!document.querySelector("#selection").hidden');
    await click('[data-selection=dictionary]');
    await wait('document.querySelector("#dialog").innerText.includes("dictionaryapi.dev")');
    assert.equal(await evaluate('window.lookupRequests'), 0);
    await click('#dialog-body button.primary');
    await wait('window.lookupRequests === 1');
    await evaluate('window.dispatchEvent(new Event("pagehide"))');
    await wait('window.lookupCanceled && !document.querySelector("#dialog").open');
    assert.equal(await evaluate('document.querySelector("#dialog-body").childElementCount'), 0);
    await wait('document.querySelector("#reader").hidden');
    await noTrace();
    await click('.library-actions .open-private');
    await submit();
    await wait('!!document.querySelector(".private-row")');
    await evaluate('window.confirm=()=>true');
    await click('.private-row button:last-child');
    await wait('!document.querySelector("#dialog").open');
    const restored = await regular();
    assert.ok(restored.books.some(b=>b.id==='demo-room' && b.cfi));
    assert.ok(restored.annotations.some(a=>a.bookId==='demo-room'));
    assert.ok(restored.sessions.some(s=>s.bookId==='demo-room'));
    assert.deepEqual(consoleErrors, []);
    console.log('PASS move, history isolation, password checks, private bookmarks, lock and restore');
  } finally { await close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
