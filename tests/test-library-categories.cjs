const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
const start = app.indexOf('const demos = [');
const end = app.indexOf('];', start);
assert.ok(start >= 0 && end > start, 'Demo catalogue must exist');

const entries = app.slice(start, end).split('\n').filter(line => line.includes('{ id:'));
assert.equal(entries.length, 195, 'Catalogue must contain all 195 books');

const paths = [];
const categories = new Set();
for (const line of entries) {
  const category = line.match(/category: ["']([^"']+)["']/)?.[1];
  const epubPath = line.match(/path: ["']([^"']+\.epub)["']/)?.[1];
  assert.ok(category, `Book is missing a category: ${line}`);
  assert.ok(epubPath, `Book is missing an EPUB path: ${line}`);
  assert.ok(!epubPath.includes('..'), `Unsafe EPUB path: ${epubPath}`);
  assert.equal(epubPath.split('/').length, 2, `EPUB must be inside one category folder: ${epubPath}`);
  assert.ok(fs.existsSync(path.join(root, 'library', epubPath)), `Missing categorized EPUB: ${epubPath}`);
  paths.push(epubPath);
  categories.add(category);
}

assert.equal(new Set(paths).size, paths.length, 'Categorized EPUB paths must be unique');
assert.equal(categories.size, 15, 'Library must expose the expected 15 categories');
assert.equal(fs.readdirSync(path.join(root, 'library')).filter(name => name.endsWith('.epub')).length, 0, 'No EPUB should remain in the library root');
assert.match(app, /Filter by category/, 'Bookshelf must provide a category filter');

console.log(`PASS library categories: ${entries.length} books in ${categories.size} folders`);
