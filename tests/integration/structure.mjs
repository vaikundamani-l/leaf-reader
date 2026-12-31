import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { once } from 'node:events';
import site from '../../scripts/site.cjs';
import server from '../../scripts/serve.cjs';

const files = site.siteFiles();
const read = name => fs.readFileSync(path.join(site.root, name), 'utf8');
function resolve(from, url) {
  const target = path.posix.join(path.posix.dirname(from), url);
  assert.ok(files.has(target), from + ' references missing public file ' + target);
  return target;
}

const html = read('index.html');
for (const [, url] of html.matchAll(/(?:href|src)="([^"#]+)"/g)) {
  if (!url.includes(':')) resolve('index.html', url);
}
for (const file of files) {
  if (!file.endsWith('.css')) continue;
  assert.ok(html.includes('href="' + file + '"'), 'Unlinked style ' + file);
  for (const [, url] of read(file).matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) {
    if (!url.startsWith('data:')) resolve(file, url);
  }
}

// Follow both static imports and lazy imports with literal module paths.
const visited = new Set();
function visit(file, stack = []) {
  assert.ok(!stack.includes(file), 'Circular imports ' + [...stack, file].join(' → '));
  if (visited.has(file)) return;
  visited.add(file);
  const imports = [
    ...read(file).matchAll(/\bimport\(['"]([^'"]+)['"]\)/g),
    ...read(file).matchAll(/^import\s+(?:[^;]*?\s+from\s+)?['"]([^'"]+)['"]/gm),
  ];
  for (const [, url] of imports) {
    assert.ok(url.startsWith('.'), 'Non-relative module ' + url);
    visit(resolve(file, url), [...stack, file]);
  }
}
visit(resolve('index.html', html.match(/type="module" src="([^"]+)"/)[1]));
assert.deepEqual(visited, new Set([...files].filter(name => name.startsWith('src/'))));

const app = server.createServer();
app.listen(0, '127.0.0.1');
await once(app, 'listening');
try {
  const base = 'http://127.0.0.1:' + app.address().port + '/';
  for (const file of [
    '',
    'src/main.js',
    'assets/styles/base.css',
    'library/personal-development-economics/room.epub',
  ]) {
    const response = await fetch(base + file);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), site.types[path.extname(file || 'index.html')]);
    await response.arrayBuffer();
  }
  for (const file of [
    '.git/config',
    'package.json',
    'src/package.json',
    'scripts/site.cjs',
    'tests/browser/app.cjs',
    'src/..%2fREADME.md',
  ]) {
    assert.equal((await fetch(base + file)).status, 404);
  }
} finally {
  app.close();
  app.closeAllConnections();
}
console.log(
  'PASS ' + visited.size + ' connected modules without import cycles, style links and public server paths'
);
