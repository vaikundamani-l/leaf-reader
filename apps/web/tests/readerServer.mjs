import http from 'node:http'
import path from 'node:path'
import fs from 'node:fs'
import site from '../../../scripts/site.cjs'

export function readerServer(resolveFile) {
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost')
    const prefix = '/leaf-reader/'
    const file = decodeURIComponent(url.pathname.slice(prefix.length)) || 'index.html'
    const root = resolveFile(file)
    if (!root) return res.writeHead(404).end()
    const absolute = path.resolve(root, file)
    if (!url.pathname.startsWith(prefix) || !absolute.startsWith(root + path.sep) ||
        !fs.statSync(absolute, { throwIfNoEntry: false })?.isFile()) {
      return res.writeHead(404).end()
    }
    res.setHeader('Content-Type', site.types[path.extname(file)] || 'application/octet-stream')
    res.setHeader('Cache-Control', 'no-cache')
    fs.createReadStream(absolute).pipe(res)
  })
}
