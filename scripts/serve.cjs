const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { root, siteFiles, types } = require('./site.cjs');

function createServer() {
  const files = siteFiles();
  return http.createServer((req, res) => {
    let file;
    try {
      file = decodeURIComponent(req.url.split('?')[0].slice(1)) || 'index.html';
    } catch {
      return res.writeHead(400).end();
    }
    if (!files.has(file)) return res.writeHead(404).end();
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-cache');
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(path.join(root, file));
    stream.on('error', () => (res.headersSent ? res.destroy() : res.writeHead(404).end()));
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  });
}

if (require.main === module) {
  const server = createServer();
  server.listen(Number(process.env.PORT || 8080), '127.0.0.1', () => {
    console.log('Leaf Reader running at http://127.0.0.1:' + server.address().port + '/');
  });
}

module.exports = { createServer };
