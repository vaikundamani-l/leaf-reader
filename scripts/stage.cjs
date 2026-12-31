const fs = require('node:fs');
const path = require('node:path');
const { root, siteFiles } = require('./site.cjs');

const output = path.join(root, '_site');
const files = siteFiles();
if (fs.existsSync(output)) {
  if (fs.lstatSync(output).isSymbolicLink() || !fs.existsSync(path.join(output, '.nojekyll'))) {
    throw new Error('Expected a generated _site directory. Move the existing path before staging.');
  }
  fs.rmSync(output, { recursive: true });
}
for (const file of files) {
  const target = path.join(output, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(root, file), target);
}
console.log('Staged ' + files.size + ' public files in _site/');
