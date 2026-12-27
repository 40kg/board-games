const fs = require('fs'),
  http = require('http'),
  path = require('path')
http
  .createServer((req, res) => {
    const file = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html'
    if (
      !/^(index.html|style.css|(assets|src)\/[\w.\/-]+)$/.test(file) ||
      file.includes('..') ||
      !fs.existsSync(file) ||
      !fs.statSync(file).isFile()
    ) {
      res.writeHead(404)
      return res.end()
    }
    res.setHeader(
      'Content-Type',
      {
        html: 'text/html',
        css: 'text/css',
        js: 'text/javascript',
        mp3: 'audio/mpeg',
        woff2: 'font/woff2',
        webp: 'image/webp',
        svg: 'image/svg+xml',
      }[path.extname(file).slice(1)] || 'text/plain',
    )
    fs.createReadStream(file).pipe(res)
  })
  .listen(4173, '127.0.0.1')
