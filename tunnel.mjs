// Mint a public Cloudflare quick tunnel for the inspection server.
//
//   node tunnel.mjs [port]
//
// Starts cloudflared (via npx if not on PATH) against 127.0.0.1:<port>,
// waits for the trycloudflare URL in the log, prints it, then keeps running.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const port = process.argv[2] || '4185'
const logPath = path.join(process.cwd(), `tunnel-${port}.log`)

// cloudflared prints the trycloudflare URL on stderr, and the npx shim does
// not pass our file handles through on Windows -- so look for the real binary
// first (PATH, then the npx cache) and spawn it directly.
function findCloudflared() {
  const dirs = (process.env.PATH || '').split(';')
  for (const d of dirs) {
    const p = path.join(d, 'cloudflared.exe')
    if (fs.existsSync(p)) return p
  }
  const cacheRoot = path.join(os.homedir(), 'AppData', 'Local', 'npm-cache', '_npx')
  try {
    for (const entry of fs.readdirSync(cacheRoot)) {
      const p = path.join(cacheRoot, entry, 'node_modules', 'cloudflared', 'bin', 'cloudflared.exe')
      if (fs.existsSync(p)) return p
    }
  } catch {
    // no npx cache
  }
  return null
}

const binary = findCloudflared()
let cmd
let args
let shell = false
if (binary) {
  cmd = binary
  args = ['tunnel', '--url', `http://127.0.0.1:${port}`]
} else {
  cmd = process.platform === 'win32' ? 'npx.cmd' : 'npx'
  args = ['--yes', 'cloudflared', 'tunnel', '--url', `http://127.0.0.1:${port}`]
  shell = process.platform === 'win32'
}

const out = fs.openSync(logPath, 'w')
const child = spawn(cmd, args, { detached: true, stdio: ['ignore', out, out], shell })
child.unref()

const started = Date.now()
const iv = setInterval(() => {
  const txt = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : ''
  const m = txt.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)
  if (m) {
    console.log('PUBLIC_URL=' + m[0])
    clearInterval(iv)
    process.exit(0)
  }
  if (Date.now() - started > 60000) {
    console.log('NO_URL\n' + txt.slice(-1500))
    clearInterval(iv)
    process.exit(1)
  }
}, 1000)
