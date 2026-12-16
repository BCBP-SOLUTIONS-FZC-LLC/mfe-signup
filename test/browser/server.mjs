// A tiny static server for the browser suite: dist/ with the sign-up CSP (from nginx/security.d/csp.conf, the
// same file the image ships) and Trusted Types enforced, the SPA rule, and the Swagger-shaped mock BFF on
// /api/v1/signup. `upgrade-insecure-requests` is left out because the suite runs on plain http://localhost;
// every other directive is the image's. For the same reason the session cookie loses `Secure` here: WebKit
// refuses a Secure cookie on http://localhost (Chromium and Firefox accept it), and the sign-up would lose its
// session. The mock and the real BFF keep it. MOCK_BFF_SCENARIO picks the BFF scenario.
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { handle, newState } from '../../dev/mock-bff/handler.ts'

const PORT = Number(process.argv[2] ?? 5110)
const ROOT = join(import.meta.dirname, '../../dist')
const csp = /add_header Content-Security-Policy "([^"]+)"/.exec(readFileSync(join(import.meta.dirname, '../../nginx/security.d/csp.conf'), 'utf8'))?.[1]
if (!csp) throw new Error('no CSP found in nginx/security.d/csp.conf')
const policy = csp.split(';').map((d) => d.trim()).filter((d) => d && !d.startsWith('upgrade-insecure-requests')).join('; ')
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' }
const state = newState()
let scenario = process.env.MOCK_BFF_SCENARIO ?? 'default'

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x')
  if (url.pathname === '/healthz') return void res.writeHead(200, { 'content-type': 'text/plain' }).end('ok')
  // The suite switches scenario with a header-free control route.
  if (url.pathname === '/__scenario') {
    scenario = url.searchParams.get('name') ?? 'default'
    return void res.writeHead(204).end()
  }
  if (url.pathname.startsWith('/api/')) {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8')
      const r = handle({ method: req.method, path: req.url, headers: req.headers, body: text ? JSON.parse(text) : undefined }, state, scenario)
      const headers = { ...r.headers }
      if (typeof headers['set-cookie'] === 'string') headers['set-cookie'] = headers['set-cookie'].replace('; Secure', '')
      res.writeHead(r.status, headers).end(r.body === undefined ? undefined : JSON.stringify(r.body))
    })
    return
  }
  const file = normalize(join(ROOT, url.pathname))
  const isFile = file.startsWith(ROOT) && existsSync(file) && statSync(file).isFile()
  const spa = !isFile && !extname(url.pathname)
  const path = isFile ? file : spa ? join(ROOT, 'index.html') : undefined
  if (!path) return void res.writeHead(404).end()
  const headers = { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'x-content-type-options': 'nosniff' }
  if (path.endsWith('.html')) Object.assign(headers, { 'content-security-policy': policy, 'cache-control': 'no-cache' })
  res.writeHead(200, headers).end(readFileSync(path))
}).listen(PORT, 'localhost', () => console.log(`browser suite server on http://localhost:${PORT}`))
