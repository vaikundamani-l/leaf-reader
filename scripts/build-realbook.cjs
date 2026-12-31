// Build the separate review copy. Production staging never reads dist/.
const fs = require('node:fs');
const path = require('node:path');
const { Script } = require('node:vm');

function buildRealBook() {
  const dir = path.join(__dirname, '..', 'prototypes', 'realbook');
  const read = file => fs.readFileSync(path.join(dir, file), 'utf8');
  // These modules have named exports, no cycles and no external imports.
  const modules = ['edition', 'model', 'print', 'renderer', 'mobile', 'studio'];
  const sources = modules.map(name => read(name + '.mjs')
    .replace(/^import \{[^}]*\} from '\.\/\w+\.mjs';$/gm, '')
    .replace(/^export /gm, ''));
  const js = '(() => {\n"use strict";\n' + sources.join('\n') + '\n})();';
  new Script(js); // Reject broken syntax or colliding module names before writing.
  const html = read('index.html')
    .replace('<link rel="stylesheet" href="studio.css">', () => '<style>\n' + read('studio.css') + '</style>')
    .replace('<script type="module" src="studio.mjs"></script>', () => '<script>\n' + js + '\n</script>');
  if (!html.includes(js) || !html.includes('<style>')) throw Error('RealBook template changed');
  const output = path.join(__dirname, '..', 'dist', 'RealBook-3D.html');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, html);
  return output;
}

if (require.main === module) console.log(buildRealBook());
module.exports = { buildRealBook };
