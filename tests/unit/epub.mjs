import assert from 'node:assert/strict';
import { deferIllustrations, disposeEpub } from '../../src/reader/epub.js';

function bookWithImages(css) {
  const requests = [];
  const urls = ['a.jpg', 'b.png', 'c.webp', 'd.gif', 'font.ttf', 'main.css'];
  const book = {
    archive: {
      getText: async () => css,
      urlCache: { '/main.css': 'blob:original', '/other': 'data:,not-a-blob' },
    },
    resolve: path => path,
    replacements: () => { requests.push('default'); },
    spine: {
      length: 4,
      hooks: { serialize: { register(fn) { book.serialize = fn; } } },
    },
    resources: {
      urls, cssUrls: ['main.css'], replacementUrls: [],
      createUrl: async path => {
        requests.push(path);
        if (path === 'b.png') throw Error('Missing');
        return 'blob:' + path;
      },
      replaceCss() { this.replacementUrls[5] = 'blob:rewritten'; },
      relativeTo: () => urls,
      substitute(html) {
        return urls.reduce((s, path, i) => s.replace(path, this.replacementUrls[i] || ''), html);
      },
    },
    destroy() {
      this.resources = undefined;
      this.archive = undefined;
    },
  };
  deferIllustrations(book);
  return { book, requests };
}

const fallback = bookWithImages('body { background:url(../a.jpg) }');
await fallback.book.replacements();
assert.deepEqual(fallback.requests, ['default']);

const { book, requests } = bookWithImages('@font-face{src:url(font.ttf)}');
await book.replacements();
assert.deepEqual(requests, ['font.ttf', 'main.css']);
const first = {}, second = {};
await Promise.all([book.serialize('a.jpg b.png', first), book.serialize('a.jpg c.webp', second)]);
assert.equal(first.output, 'blob:a.jpg ');
assert.equal(second.output, 'blob:a.jpg blob:c.webp');
assert.deepEqual(requests, ['font.ttf', 'main.css', 'a.jpg', 'b.png', 'c.webp']);

const revoked = [];
const revoke = URL.revokeObjectURL;
try {
  URL.revokeObjectURL = url => revoked.push(url);
  const late = book.serialize('d.gif', {});
  disposeEpub(book);
  await late;
  assert.deepEqual(revoked.sort(), ['blob:a.jpg', 'blob:c.webp', 'blob:d.gif', 'blob:font.ttf', 'blob:original', 'blob:rewritten']);
} finally {
  URL.revokeObjectURL = revoke;
}
console.log('PASS lazy illustrations, CSS fallback, concurrent requests and URL cleanup after close');
