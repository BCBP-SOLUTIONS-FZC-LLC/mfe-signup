// `npm run dev:mock-bff` (port 5009); the dev server proxies /api to it. Pick a scenario with
// MOCK_BFF_SCENARIO=slug-taken|provisioning|email-unavailable|rate-limited-ip|session-expired|failed|paid|…
import { createServer } from 'node:http'
import { handle, newState } from './handler.ts'

const scenario = process.env.MOCK_BFF_SCENARIO ?? 'default'
const state = newState()
const server = createServer((req, res) => {
  const chunks: Buffer[] = []
  req.on('data', (c: Buffer) => chunks.push(c))
  req.on('end', () => {
    const text = Buffer.concat(chunks).toString('utf8')
    let body: unknown
    try {
      body = text ? JSON.parse(text) : undefined
    } catch {
      res.writeHead(400).end()
      return
    }
    const r = handle({ method: req.method ?? 'GET', path: req.url ?? '/', headers: req.headers as Record<string, string | undefined>, body }, state, scenario)
    res.writeHead(r.status, r.headers)
    res.end(r.body === undefined ? undefined : JSON.stringify(r.body))
  })
})
server.listen(5009, 'localhost', () => console.log(`mock bff on http://localhost:5009 (scenario: ${scenario})`))
