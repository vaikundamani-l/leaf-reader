import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cleanWordForDictionary } from '../../src/study/lookup.js';
import { splitTextToChunks } from '../../src/reader/speech.js';
import { readingHistory } from '../../src/insights/history.js';
import { validateZipEntryPath, checkArchive } from '../../src/storage/archive.js';
import { isSafeCoverUrl, isValidBookId } from '../../src/storage/backup.js';
import { createSettings } from '../../src/settings/page.js';
import site from '../../scripts/site.cjs';
const { root } = site;

console.log('--- RUNNING UNIT & SECURITY TESTS ---');

// 1. Check CSP in index.html
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.ok(
  indexHtml.includes('<meta http-equiv="Content-Security-Policy"'),
  'CSP meta tag must be present in index.html'
);
assert.ok(indexHtml.includes("default-src 'self'"), 'CSP must define default-src');
assert.ok(indexHtml.includes("script-src 'self';"), 'Scripts must be local and external to the markup');
assert.ok(indexHtml.includes("object-src 'none'"));
assert.ok(indexHtml.includes("base-uri 'self'"), 'EPUB chapters must resolve local paths only');
assert.ok(indexHtml.includes('https://api.dictionaryapi.dev'), 'CSP must allow dictionaryapi');
assert.ok(indexHtml.includes('https://api.mymemory.translated.net'), 'CSP must allow translation API');
console.log('✓ PASS: Content Security Policy configuration');

// 2. Check manifest.json
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
assert.equal(manifest.name, 'Leaf Reader');
assert.equal(manifest.display, 'standalone');
assert.equal(manifest.id, './');
assert.ok(
  manifest.icons.some(icon => icon.sizes === '192x192' && icon.type === 'image/png'),
  'Manifest must have a 192px PNG icon'
);
assert.ok(
  manifest.icons.some(icon => icon.sizes === '512x512' && icon.type === 'image/png'),
  'Manifest must have a 512px PNG icon'
);
assert.ok(
  manifest.icons.some(icon => icon.purpose === 'maskable'),
  'Manifest must have a maskable icon'
);
for (const icon of manifest.icons) {
  assert.ok(fs.existsSync(path.join(root, icon.src)), `Manifest icon must exist: ${icon.src}`);
}
assert.ok(indexHtml.includes('rel="apple-touch-icon"'), 'iOS home-screen icon must be configured');
assert.ok(indexHtml.includes('apple-mobile-web-app-capable'), 'iOS standalone mode must be configured');
const events = new Map();
globalThis.window = {
  addEventListener(name, listener) {
    events.set(name, listener);
  },
};
createSettings({ app: { view: 'library' } });
assert.ok(events.has('beforeinstallprompt'));
assert.ok(events.has('appinstalled'));
delete globalThis.window;
console.log('✓ PASS: Web App Manifest structure and icons');

// 3. Test Dictionary Word Cleaner
assert.equal(cleanWordForDictionary('“chapter,”'), 'chapter');
assert.equal(cleanWordForDictionary('reading...'), 'reading');
assert.equal(cleanWordForDictionary('“தமிழ்!”'), 'தமிழ்');
assert.equal(cleanWordForDictionary('(philosophical)'), 'philosophical');
assert.equal(cleanWordForDictionary('  tranquil!  '), 'tranquil');
console.log('✓ PASS: Dictionary word cleaner strips punctuation safely');

// 4. Test TTS Sentence Splitter
const testParagraph = 'It was the best of times. It was the worst of times! Was it truly? Indeed, my friend.';
const chunks = splitTextToChunks(testParagraph);
assert.equal(chunks.length, 4);
assert.equal(chunks[0], 'It was the best of times.');
assert.equal(chunks[1], 'It was the worst of times!');
assert.equal(chunks[2], 'Was it truly?');
assert.equal(chunks[3], 'Indeed, my friend.');
console.log('✓ PASS: TTS sentence chunker segments dialogue and sentences properly');

// 5. Test Reading Streak Calculation

const now = new Date(2026, 2, 9, 12);
assert.equal(readingHistory([], now).streak, 0);
assert.equal(readingHistory([{ day: '2026-03-09', seconds: 120 }], now).streak, 1);
assert.equal(
  readingHistory(
    ['09', '08', '07'].map(day => ({ day: '2026-03-' + day, seconds: 120 })),
    now
  ).streak,
  3
);
assert.throws(() => checkArchive({ files: { '../book': {} } }, 'backup'), /unsafe/);
assert.throws(
  () => checkArchive({ files: { book: { _data: { uncompressedSize: 400 * 1024 * 1024 } } } }, 'EPUB'),
  /limits/
);
assert.equal(isValidBookId('meta'), false);
console.log('✓ PASS: Reading streak calculation accuracy');

// 6. Test ZIP Slip Protection Pattern
assert.equal(validateZipEntryPath('books/123.epub'), true);
assert.equal(validateZipEntryPath('leaf.json'), true);
assert.equal(validateZipEntryPath('../../etc/passwd'), false);
assert.equal(validateZipEntryPath('/root/evil'), false);
assert.equal(validateZipEntryPath('books/../../evil.js'), false);
console.log('✓ PASS: Zip Slip path traversal detection');

// 7. Test Book ID Validation Pattern
assert.equal(isValidBookId('demo-garden'), true);
assert.equal(isValidBookId('3f8b9a10-482a-41f2-bf81-9dfba519ad54'), true);
assert.equal(isValidBookId('../evil'), false);
assert.equal(isValidBookId('book;rm -rf /'), false);
assert.equal(isValidBookId(''), false);
console.log('✓ PASS: Book ID strict alphanumeric validation');

// 8. Test Malicious Book Cover Sanitization
assert.equal(
  isSafeCoverUrl(
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  ),
  true
);
assert.equal(isSafeCoverUrl('javascript:alert(1)'), false);
assert.equal(isSafeCoverUrl('data:text/html,<script>alert(1)</script>'), false);
assert.equal(isSafeCoverUrl('http://evil.com/tracker.png'), false);
console.log('✓ PASS: Cover URL injection sanitizer');

console.log('ALL UNIT & SECURITY TESTS PASSED!\n');
