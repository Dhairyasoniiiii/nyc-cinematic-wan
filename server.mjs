// Range-capable static server (python http.server has no Range support,
// which video scrubbing needs). Run: node server.mjs  (PORT env optional, default 4181)
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const port = process.env.PORT ? Number(process.env.PORT) : 4181
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mp4': 'video/mp4',
  '.jpg': 'image/jpeg',
  '.md': 'text/markdown; charset=utf-8',
}

http
  .createServer((req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost')
      let rel = decodeURIComponent(url.pathname)
      if (rel === '/') rel = '/index.html'
      const file = path.join(root, rel)
      if (!file.startsWith(root)) {
        res.writeHead(403)
        return res.end()
      }
      fs.stat(file, (err, st) => {
        if (err || !st.isFile()) {
          res.writeHead(404)
          return res.end('not found')
        }
        const type = MIME[path.extname(file)] || 'application/octet-stream'
        const range = req.headers.range
        if (range) {
          const m = /^bytes=(\d+)-(\d*)$/.exec(range)
          if (m) {
            const start = Number(m[1])
            const end = m[2] ? Number(m[2]) : st.size - 1
            if (start >= st.size) {
              res.writeHead(416, { 'Content-Range': `bytes */${st.size}` })
              return res.end()
            }
            const chunkEnd = Math.min(end, st.size - 1)
            res.writeHead(206, {
              'Content-Type': type,
              'Content-Range': `bytes ${start}-${chunkEnd}/${st.size}`,
              'Accept-Ranges': 'bytes',
              'Content-Length': chunkEnd - start + 1,
            })
            return fs.createReadStream(file, { start, end: chunkEnd }).pipe(res)
          }
        }
        res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes' })
        fs.createReadStream(file).pipe(res)
      })
    } catch {
      res.writeHead(500)
      res.end()
    }
  })
  .listen(port, '127.0.0.1', () => console.log(`serving ${root} on ${port}`))
