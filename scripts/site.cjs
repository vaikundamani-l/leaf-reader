const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const types = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.epub': 'application/epub+zip',
  '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

// The local server, tests and Pages artifact use exactly the same public files.
function siteFiles() {
  const files = new Set(['.nojekyll', 'index.html', 'sw.js', 'manifest.json']);
  function collect(directory, extensions) {
    for (const entry of fs.readdirSync(path.join(root, directory), { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const file = directory + '/' + entry.name;
      if (entry.isDirectory()) collect(file, extensions);
      if (entry.isFile() && extensions.includes(path.extname(file))) files.add(file);
    }
  }
  collect('src', ['.js']);
  collect('assets', ['.css', '.webp']);
  collect('icons', ['.png', '.svg']);
  collect('vendor', ['.js', '.pfb', '.ttf', '.txt']);
  collect('library', ['.epub']);
  return files;
}

module.exports = { root, siteFiles, types };
