import http from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { extname } from 'node:path'

// Serve only compiled PWA assets. Bind to loopback behind Tailscale Serve.
const root = new URL('./dist/', import.meta.url)
const types = { '.gz':'application/octet-stream', '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' }
const files = new Map()
for (const path of ['index.html', 'manifest.webmanifest', 'sw.js', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'vite.svg',
  ...readdirSync(new URL('assets/', root)).filter(x => /^[\w-]+-[\w-]+\.(js|css|traineddata\.gz)$/.test(x)).map(x=>'assets/'+x)]) {
  files.set('/'+path, readFileSync(new URL(path, root)))
}
http.createServer((req, res) => {
  const path = req.url.split('?')[0]
  if (path.startsWith('/api/v1/')) {
    const headers = {}
    for (const name of ['content-type','authorization','accept']) {
      if (req.headers[name]) headers[name] = req.headers[name]
    }
    const upstream = http.request({hostname:'127.0.0.1', port:Number(process.env.FINANCE_API_PORT || 5078), method:req.method, path:req.url, headers}, response => {
      res.writeHead(response.statusCode, response.headers)
      response.pipe(res)
    })
    upstream.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end() })
    upstream.setTimeout(55000, () => upstream.destroy())
    req.pipe(upstream)
    return
  }
  const key = files.has(path) ? path : '/index.html'
  if (!['HEAD','GET'].includes(req.method) || (key !== path && path.includes('.'))) {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, {'Content-Type':types[extname(key)], 'Cache-Control':'no-cache',
    'X-Content-Type-Options':'nosniff', 'X-Frame-Options':'DENY',
    'Content-Security-Policy':key.startsWith('/assets/ocr-worker-')?"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'":"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://api.nal.usda.gov https://world.openfoodfacts.org https://api.open-meteo.com https://geocoding-api.open-meteo.com https://api.bigdatacloud.net; frame-ancestors 'none'; base-uri 'none'"})
  res.end(files.get(key))
}).listen(Number(process.env.FINANCE_WEB_PORT || 5179),'127.0.0.1',()=>console.log('Private PWA ready'))
