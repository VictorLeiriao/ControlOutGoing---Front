import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const out = process.argv[2] || 'dist'
const files = ['/index.html', '/manifest.webmanifest', '/icon-180.png', '/icon-192.png', '/icon-512.png',
  ...readdirSync(out + '/assets').map(name => '/assets/' + name)]
const template = readFileSync('public/sw.js', 'utf8')
const hash = createHash('sha256').update(template)
for (const path of files) hash.update(readFileSync(out + path))
writeFileSync(out + '/sw.js', template.replace("['__PRECACHE__']", JSON.stringify(files))
  .replace('__VERSION__', hash.digest('hex').slice(0, 16)))
