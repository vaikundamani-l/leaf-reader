// Use an isolated profile so benchmark activity never touches a personal library.
const { launchBrowser } = require('../tests/support/browser.cjs');
const assert = require('node:assert/strict');

async function benchmark() {
  const { close, send, evaluate, url, consoleErrors } = await launchBrowser();
  try {
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');
    await send('Network.setBypassServiceWorker', {bypass:true});
    await send('Page.addScriptToEvaluateOnNewDocument', {source:
      "delete Navigator.prototype.serviceWorker;"});
    await send('Page.navigate', {url});
    for (let i = 0; i < 200; i++) {
      await new Promise(resolve => setTimeout(resolve, 50));
      if (await evaluate("!!document.querySelector('#books .book-open')")) break;
    }
    const scripts = await evaluate(`performance.getEntriesByType('resource')
      .filter(e => e.name.endsWith('.js')).map(e => e.decodedBodySize)`);
    console.log('Shelf JS requests', scripts.length, 'decoded bytes', scripts.reduce((a,b)=>a+b,0));
    const results = await evaluate(`(async()=>{
      const times=[];
      const wait = async predicate => {
        const end=performance.now()+30000;
        while(!predicate()){
          if(performance.now()>end)throw Error('Reader timeout');
          await new Promise(resolve=>setTimeout(resolve,16));
        }
      };
      const button=()=>document.querySelector('[data-book-id="demo-gita-children"] .book-open');
      for(let i=0;i<3;i++){
        const start=performance.now();
        button().click();
        await wait(()=>document.querySelector('#viewer iframe') && document.querySelector('#reader-loading').hidden);
        times.push(Math.round(performance.now()-start));
        await wait(()=>document.querySelector('#position').textContent.includes('p. '));
        document.querySelector('#close-reader').click();
        await wait(()=>document.querySelector('#reader').hidden && button());
      }
      return times;
    })()`);
    console.log('Tamil EPUB first open and two reopens in milliseconds',results);
    assert.deepEqual(consoleErrors, []);
  } finally {
    await close();
  }
}
benchmark().catch(error=>{console.error(error); process.exitCode=1;});
