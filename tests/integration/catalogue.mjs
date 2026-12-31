import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { catalogue as entries } from '../../src/library/catalogue.js';
import { reconcileCatalogue } from '../../src/storage/library.js';
import site from '../../scripts/site.cjs';

const { root } = site;
assert.equal(new Set(entries.map(b => b.id)).size, entries.length);
assert.equal(entries.length, 195, 'Catalogue must contain all 195 books');

const paths = [];
const categories = new Set();
for (const { category, path: epubPath, id } of entries) {
  assert.ok(category, 'Book missing a category ' + id);
  assert.ok(epubPath?.endsWith('.epub'), 'Book missing an EPUB path ' + id);
  assert.ok(!epubPath.includes('..'), `Unsafe EPUB path: ${epubPath}`);
  assert.equal(epubPath.split('/').length, 2, `EPUB must be inside one category folder: ${epubPath}`);
  assert.ok(fs.existsSync(path.join(root, 'library', epubPath)), `Missing categorized EPUB: ${epubPath}`);
  paths.push(epubPath);
  categories.add(category);
}

assert.equal(new Set(paths).size, paths.length, 'Categorized EPUB paths must be unique');
assert.equal(categories.size, 15, 'Library must expose the expected 15 categories');
assert.equal(
  fs.readdirSync(path.join(root, 'library')).filter(name => name.endsWith('.epub')).length,
  0,
  'No EPUB should remain in the library root'
);

assert.deepEqual(
  new Set([...site.siteFiles()].filter(f => f.endsWith('.epub'))),
  new Set(paths.map(p => 'library/' + p))
);
const [first, hidden] = entries;
const original = { ...first, path: 'legacy.epub', favorite: true, progress: 43, title: 'My title' };
const books = [original];
const removed = id => id === hidden.id;
assert.equal(reconcileCatalogue(books, entries, removed), true);
assert.equal(reconcileCatalogue(books, entries, removed), false);
assert.equal(books.length, entries.length - 1);
assert.equal(
  books.some(b => b.id === hidden.id),
  false
);
assert.deepEqual(books[0], { ...first, favorite: true, progress: 43, title: 'My title' });
console.log(`PASS library categories: ${entries.length} books in ${categories.size} folders`);
