const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { launchBrowser } = require('../support/browser.cjs');
const Zip = require('../../vendor/jszip.min.js');
const fs = require('node:fs');
const path = require('node:path');

// A two-page, searchable PDF with the standard Helvetica font.
function samplePdf() {
  const pages = ['First page', 'Garden path'].map(word => 'BT /F1 20 Tf 20 210 Td (' + word + ') Tj ET');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>',
    ...[6, 7].map(n => '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 280] ' +
      '/Resources << /Font << /F1 5 0 R >> >> /Contents ' + n + ' 0 R >>'),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ...pages.map(stream => '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream'),
  ];
  let pdf = '%PDF-1.4\n', offsets = '';
  objects.forEach((object, index) => {
    offsets += String(pdf.length).padStart(10, '0') + ' 00000 n \n';
    pdf += (index + 1) + ' 0 obj\n' + object + '\nendobj\n';
  });
  return pdf + 'xref\n0 8\n0000000000 65535 f \n' + offsets +
    'trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n' + pdf.length + '\n%%EOF\n';
}

async function run() {
  const { evaluate, send, url, close, consoleErrors } = await launchBrowser();
  const click = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  async function wait(condition) {
    for (let i = 0; i < 125; i++) {
      if (await evaluate(condition)) return;
      await delay(60);
    }
    throw Error(condition + ' timed out. ' + await evaluate('document.querySelector("#toast")?.innerText') + consoleErrors);
  }
  const picture = fs.readFileSync(path.join(__dirname, '../../icons/icon-192.png'));
  const comic = new Zip();
  for (const n of [10, 2, 1]) comic.file('page' + n + '.png', picture);
  const samples = {
    'Notes.txt': Buffer.from('தமிழ் கதைகள்\n\nThe river flows north.\n\n'.repeat(75)),
    'Picture.png': picture,
    'Tables.md': Buffer.from('# Markdown\n\n|Day|One|\n|---|---|\n|Mon|12|\n\n    const a = 1\n\n![Leaf](Picture.png)'),
    'Story.html': Buffer.from('<h1>Local story</h1><p>Read this offline.</p><script>window.bad=true</script>'),
    'Document.pdf': Buffer.from(samplePdf()),
    'Panels.cbz': await comic.generateAsync({ type: 'nodebuffer' }),
    // 1.6 seconds of digital silence encoded with ffmpeg for local decoder checks.
    'Silence.mp3': Buffer.from('SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYxLjcuMTAzAAAAAAAAAAAAAAD/4zjAAAAAAAAAAAAASW5mbwAAAA8AAAAZAAAH4AAkJCQtLS0tNjY2NkBAQEBJSUlJUlJSUltbW1tkZGRkbW1tbXZ2dnaAgICAiYmJiZKSkpKbm5ubpKSkpK2tra22tra2wMDAwMnJycnS0tLS29vb2+Tk5OTt7e3t9vb29v////8AAAAATGF2YzYxLjE5AAAAAAAAAAAAAAAAJAQAAAAAAAAAB+BpB6IHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/4xjEAAAAA0gAAAAATEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjEOwAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjEdgAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjEsQAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/4xjExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=', 'base64'),
    'Quiet.m4b': Buffer.from('AAAAHGZ0eXBpc29tAAACAGlzb21pc28ybXA0MQAAAAhmcmVlAAAAgW1kYXTeAgBMYXZjNjEuMTkuMTAxAAIwQA4BGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHAAADbm1vb3YAAABsbXZoZAAAAAAAAAAAAAAAAAAAA+gAAAZAAAEAAAEAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAKZdHJhawAAAFx0a2hkAAAAAwAAAAAAAAAAAAAAAQAAAAAAAAZAAAAAAAAAAAAAAAABAQAAAAABAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAJGVkdHMAAAAcZWxzdAAAAAAAAAABAAAGQAAABAAAAQAAAAACEW1kaWEAAAAgbWRoZAAAAAAAAAAAAAAAAAAAPoAAAGgAVcQAAAAAAC1oZGxyAAAAAAAAAABzb3VuAAAAAAAAAAAAAAAAU291bmRIYW5kbGVyAAAAAbxtaW5mAAAAEHNtaGQAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAYBzdGJsAAAAfnN0c2QAAAAAAAAAAQAAAG5tcDRhAAAAAAAAAAEAAAAAAAAAAAABABAAAAAAPoAAAAAAADZlc2RzAAAAAAOAgIAlAAEABICAgBdAFQAAAAABDYgAAAJFBYCAgAUUCFblAAaAgIABAgAAABRidHJ0AAAAAAABDYgAAAJFAAAAGHN0dHMAAAAAAAAAAQAAABoAAAQAAAAAHHN0c2MAAAAAAAAAAQAAAAEAAAAaAAAAAQAAAHxzdHN6AAAAAAAAAAAAAAAaAAAAFQAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAUc3RjbwAAAAAAAAABAAAALAAAABpzZ3BkAQAAAHJvbGwAAAACAAAAAf//AAAAHHNiZ3AAAAAAcm9sbAAAAAEAAAAaAAAAAQAAAGF1ZHRhAAAAWW1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAG1kaXJhcHBsAAAAAAAAAAAAAAAALGlsc3QAAAAkqXRvbwAAABxkYXRhAAAAAQAAAABMYXZmNjEuNy4xMDM=', 'base64'),
  };
  try {
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await send('Page.navigate', { url });
    await wait('!!document.querySelector(".book-open")');
    await click('#import');
    assert.deepEqual(await evaluate('Array.from(document.querySelectorAll("#import-menu button"), b=>b.innerText.trim())'), ['Choose files', 'Web Reader']);
    assert.ok(await evaluate('!document.querySelector(".open-web, #dialog[open]") && document.querySelector("#import-menu").getBoundingClientRect().right <= innerWidth'));
    await click('#breadcrumb');
    assert.ok(await evaluate('document.querySelector("#import-menu").hidden'));
    await click('#import');
    await click('#choose-web');
    await wait('!!document.querySelector(".web-import")');
    await click('#dismiss');
    await wait('!history.state.leafReader.dialog');
    await click('#import');
    const data = Object.entries(samples).map(([name, bytes]) => [name, bytes.toString('base64')]);
    await evaluate('(() => {const dt = new DataTransfer();for (const [name, code] of ' + JSON.stringify(data) +
      ') dt.items.add(new File([Uint8Array.from(atob(code), c => c.charCodeAt(0))], name));' +
      'const input=document.querySelector("#files");input.files=dt.files;input.dispatchEvent(new Event("change"));})()');
    const list = '(async()=> (await (await import("./src/storage/database.js")).get("meta")).books.filter(b=>!b.demo))()';
    await wait(list + '.then(books=>books.length===7)');
    const books = await evaluate(list);
    const open = async format => {
      const b = books.find(x => x.format === format);
      assert.ok(b, format);
      await click('[data-book-id="' + b.id + '"] .book-open');
      await wait('!document.querySelector("#reader").hidden && document.querySelector("#reader-loading").hidden');
    };
    const exit = async () => {
      await click('#close-reader');
      await wait('document.querySelector("#reader").hidden');
    };
    const doc = 'document.querySelector("#viewer iframe")?.contentDocument';
    await open('md');
    await wait(doc + '?.querySelector("table td") && ' + doc + '.querySelector("pre code") && ' + doc + '.images[0].naturalWidth');
    await exit();
    await open('txt');
    await wait(doc + '?.body.innerText.includes("தமிழ்")');
    await exit();
    await open('html');
    assert.ok(await evaluate('!' + doc + '.querySelector("script") && ' + doc + '.body.innerText.includes("Read this offline")'));
    await exit();
    await open('pdf');
    await wait('!!document.querySelector(".page-stage canvas")');
    await click('[aria-label="Zoom in"]');
    await wait('document.querySelector(".page-tools").textContent.includes("125%")');
    await click('.page-tools button:nth-child(4)');
    await evaluate('document.querySelector(".page-find input").value="garden"; document.querySelector(".page-find").requestSubmit()');
    await wait('!!document.querySelector("#dialog-body .stack button")');
    await click('#dialog-body .stack button');
    await wait('!history.state.leafReader.dialog && document.querySelector(".page-number").textContent==="2 / 2"');
    await click('[aria-label="Bookmark page"]');
    await exit();
    await open('pdf');
    await wait('document.querySelector(".page-stage canvas") && document.querySelector(".page-number").textContent==="2 / 2"');
    assert.equal(await evaluate('document.querySelector("[aria-label=\\"Bookmark page\\"]").getAttribute("aria-pressed")'), 'true');
    await exit();
    await open('cbz');
    await wait('document.querySelector(".page-stage img")?.alt==="page1.png"');
    await click('.page-tools button:nth-child(4)');
    // Let Chrome publish the new hit-test regions after switching from PDF to CBZ.
    await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))');
    const [left, y, width] = await evaluate(`(() => {
      const box = document.querySelector('.page-stage').getBoundingClientRect();
      return [box.left, box.top + box.height / 2, box.width];
    })()`);
    for (let i = 0; i <= 5; i++) {
      const x = left + width * (.25 + i * .09);
      await send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{ x, y }] });
      await delay(32);
    }
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await wait('document.querySelector(".page-stage img")?.alt==="page2.png"');
    await exit();
    for (const format of ['mp3','m4b']) {
      await open(format);
      await wait('document.querySelector("audio")?.duration > 0');
      await evaluate('const speed' + format + '=document.querySelector(".audio-card select");speed' + format +
        '.value="1.5";speed' + format + '.dispatchEvent(new Event("change"))');
      assert.equal(await evaluate('document.querySelector("audio").playbackRate'), 1.5);
      await click('#audio-timer');
      await click('#dialog .timer-group button');
      await wait('document.querySelector("#audio-timer").textContent.includes("Sleep ·")');
      await click('#dismiss');
      await wait('!history.state.leafReader.dialog');
      await exit();
      assert.ok(!await evaluate('document.querySelector("audio")'));
    }
    const restored = await evaluate('(async()=>{' +
      'const {loadLibrary}=await import("./src/storage/library.js");const store=await loadLibrary();' +
      'const {exportBackup,readBackup,mergeBackup}=await import("./src/storage/backup.js");' +
      'const z=await JSZip.loadAsync(await (await exportBackup(store,new JSZip())).arrayBuffer());' +
      'const copy={books:[],annotations:[],sessions:[],vocabulary:[],prefs:{}};const sizes=[];' +
      'await mergeBackup(copy,await readBackup(z),z,async (id,data)=>sizes.push(data.byteLength));' +
      'return [sizes.length,sizes.every(Boolean),copy.books.find(b=>b.format==="pdf").pageMarks];})()');
    assert.deepEqual(restored, [7, true, [2]]);
    assert.deepEqual(consoleErrors, []);
    console.log('PASS universal import, linked images, local HTML, PDF tools, manga swipe, audio decoding, sleep controls and backups');
  } finally { await close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
