// Stage only the browser modules and assets needed by the static site.
// The existing Pages jobs start with npm test or npm run stage on a fresh checkout.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { dependencies } = require('../package.json');
const modules = path.resolve(__dirname, '../node_modules');
if (!fs.existsSync(modules)) {
  execFileSync(process.execPath, [process.env.npm_execpath, 'ci', '--ignore-scripts', '--omit=optional', '--no-audit', '--no-fund'],
    { stdio: 'inherit' });
}
for (const [name, version] of Object.entries(dependencies)) {
  if (require(path.join(modules, name, 'package.json')).version !== version)
    throw Error('Run npm ci to install the pinned reader dependencies.');
}
const dir = path.resolve(__dirname, '../vendor/formats');
fs.mkdirSync(dir, { recursive: true });
for (const [source, target] of [
  ['marked/lib/marked.esm.js', 'marked.js'],
  ['marked/LICENSE.md', 'marked-license.txt'],
  ['pdfjs-dist/legacy/build/pdf.min.mjs', 'pdf.js'],
  ['pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'pdf.worker.js'],
  ['pdfjs-dist/LICENSE', 'pdf-license.txt'],
  ['pdfjs-dist/standard_fonts', 'standard_fonts'],
  ['pdfjs-dist/standard_fonts/LICENSE_FOXIT', 'foxit-license.txt'],
  ['pdfjs-dist/standard_fonts/LICENSE_LIBERATION', 'liberation-license.txt'],
]) fs.cpSync(path.join(modules, source), path.join(dir, target), { recursive: true });
