import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { brand } from '../brand.ts'
export const mime: Record<string, string> = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
  '.xml': 'application/xml',
  '.ttf': 'font/ttf',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
}
export async function serve(port = 0, dir = 'dist') {
  const root = resolve(dir)
  const server = createServer(async (req, res) => {
    try {
      const raw = new URL(req.url!, 'http://127.0.0.1').pathname
      const path = raw.startsWith(brand.base) ? raw.slice(brand.base.length) : raw.slice(1)
      const file = resolve(root, path + (raw.endsWith('/') ? 'index.html' : ''))
      if (!file.startsWith(root + sep) || !mime[extname(file)]) throw Error()
      const data = await readFile(file)
      res.writeHead(200, { 'Content-Type': mime[extname(file)] })
      res.end(data)
    } catch {
      const missing = await readFile(resolve(root, '404.html')).catch(() => undefined)
      res.writeHead(404, { 'Content-Type': mime['.html'] })
      res.end(missing)
    }
  })
  await new Promise<void>((ok, reject) => server.once('error', reject).listen(port, '127.0.0.1', ok))
  const addr = server.address()
  if (typeof addr !== 'object' || !addr) throw Error()
  return { server, origin: 'http://127.0.0.1:' + addr.port }
}
if (import.meta.main)
  console.log(
    (await serve(Number(process.argv[2] || 4173))).origin + (process.argv[3] === 'demo' ? '/demo/' : '/'),
  )
