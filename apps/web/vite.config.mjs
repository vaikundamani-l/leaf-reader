import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { defineConfig } from 'vite'
import { createRequire } from 'node:module'
const site = createRequire(import.meta.url)('../../scripts/site.cjs')

// Keep native reader modules at their existing relative URLs. The web worker,
// PDF worker, local fonts and book archives resolve resources from those paths.
const { root, siteFiles, types } = site
const fromRoot = name => path.join(root, name)
const read = name => fs.readFileSync(fromRoot(name), 'utf8')
const assets = [...siteFiles()].filter(name => !['index.html', 'sw.js', 'src/main.js'].includes(name))
const shared = new Set(assets)

// The two upstream unload listeners retain disposed EPUB managers and trigger
// a browser policy error. Reader disposal is explicit in src/reader/engine.js.
// Restrict the adaptation to this version of the file and the v3 output.
function epubForWeb() {
  let source = read('vendor/epub.min.js')
  for (const body of ['this.destroy()', 'this.ignore=!0,this.destroy()']) {
    const listener = 'window.addEventListener("unload",function(t){' + body + '}.bind(this)),'
    if (!source.includes(listener)) throw Error('Review EPUB.js lifecycle after vendor update')
    source = source.replace(listener, '')
  }
  return source
}

function shell(html) {
  const template = read('index.html')
  const head = template.match(/<head>([\s\S]*?)<\/head>/)?.[1].replace(/<title>.*?<\/title>/, '')
  const reader = template.match(/<section id="reader"[\s\S]*?(?=<script type="module")/)?.[0]
  if (!head || !reader) throw Error('Shared reader markup is missing')
  return html.replace('<!-- shared-head -->', () => head).replace('<!-- shared-reader -->', () => reader)
}

function stage(output) {
  for (const file of assets) {
    const target = path.join(output, file)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    if (file === 'vendor/epub.min.js') fs.writeFileSync(target, epubForWeb())
    else fs.copyFileSync(fromRoot(file), target)
  }
  const worker = read('sw.js').split('// End of generated offline assets.\n')[1]
  if (!worker) throw Error('Missing service worker logic')
  const files = fs.readdirSync(output, { recursive: true, withFileTypes: true })
    .filter(file => file.isFile())
    .map(file => path.relative(output, path.join(file.parentPath, file.name)).split(path.sep).join('/'))
    .filter(file => !['.nojekyll', 'sw.js'].includes(file) &&
      (!file.startsWith('library/') || file === 'library/personal-development-economics/room.epub'))
    .sort()
  const digest = createHash('sha256').update(worker)
  for (const file of files) digest.update(file).update('\0').update(fs.readFileSync(path.join(output, file)))
  const cache = 'leaf-shell-' + digest.digest('hex').slice(0, 16)
  fs.writeFileSync(path.join(output, 'sw.js'), [
    'const CACHE = ' + JSON.stringify(cache) + ';',
    'const ASSETS = ' + JSON.stringify(['./', ...files]) + ';',
    worker,
  ].join('\n'))
  console.log(cache, files.length, 'offline files')
}

export default defineConfig({
  base: './',
  publicDir: false,
  server: { fs: { allow: [import.meta.dirname, fromRoot('src')] } },
  build: { target: 'es2022' },
  plugins: [{
    name: 'leaf-shared-reader',
    transformIndexHtml: { order: 'post', handler: shell },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const file = decodeURI(req.url.split('?')[0].slice(1))
        if (!shared.has(file)) return next()
        res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream')
        if (file === 'vendor/epub.min.js') return res.end(epubForWeb())
        fs.createReadStream(fromRoot(file)).on('error', next).pipe(res)
      })
    },
    writeBundle(options) { stage(options.dir) },
  }],
})
