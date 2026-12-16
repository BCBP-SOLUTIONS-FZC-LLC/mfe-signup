// Contract harness: runs the adapter through the real SDK ApiClient with a stubbed fetch, then checks what
// it sent and what it was given against the vendored bff-signup Swagger (docs/api, pinned by SHA-256):
// the operation exists for the method and path, the body validates and has no field the schema does not
// know, a required header is present, and a fixture answer validates against its status' schema.
import { createApiClient } from '@bcbp-solutions-fzc-llc/frontend-sdk/http'
import Ajv, { type ValidateFunction } from 'ajv'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { rs } from '@rstest/core'
import { parse } from 'yaml'

export const API_DIR = join(__dirname, '../../docs/api')

type Schema = Record<string, unknown>
interface Parameter { in: string; name: string; required?: boolean; schema?: Schema }
interface Operation { parameters?: Parameter[]; responses?: Record<string, { schema?: Schema }> }
interface Doc { basePath: string; paths: Record<string, Record<string, Operation>>; definitions: Record<string, Schema> }

export const loadDoc = (file: string): Doc => parse(readFileSync(join(API_DIR, file), 'utf8')) as Doc
export const bff = loadDoc('signup-bff.swagger.yaml')

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const
const index = Object.entries(bff.paths).flatMap(([path, item]) =>
  METHODS.flatMap((m) => {
    const op = item[m]
    if (!op) return []
    const full = `${bff.basePath}${path}`
    const regex = new RegExp(`^${full.split(/(\{[^}]+\})/).map((p) => (p.startsWith('{') ? '[^/]+' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('')}$`)
    return [{ path, full, method: m.toUpperCase(), op, regex }]
  }),
)

export const operations = index.map((o) => `${o.method} ${o.path}`)

export function findOperation(method: string, pathname: string) {
  const hits = index.filter((o) => o.method === method && o.regex.test(pathname))
  if (hits.length === 0) throw new Error(`no Swagger operation for ${method} ${pathname}`)
  hits.sort((a, b) => b.full.replace(/\{[^}]+\}/g, '').length - a.full.replace(/\{[^}]+\}/g, '').length)
  return hits[0]!
}

const ajv = new Ajv({ strict: false, allErrors: true, validateFormats: false })
const validators = new Map<string, ValidateFunction>()
const resolveRef = (schema: Schema | undefined): Schema | undefined => {
  const ref = schema?.['$ref']
  return typeof ref === 'string' ? resolveRef(bff.definitions[ref.replace('#/definitions/', '')]) : schema
}
function validator(schema: Schema): ValidateFunction {
  const key = JSON.stringify(schema)
  let v = validators.get(key)
  if (!v) validators.set(key, (v = ajv.compile({ ...schema, definitions: bff.definitions })))
  return v
}

function unknownKeys(schema: Schema | undefined, value: unknown, path: string): string[] {
  const s = resolveRef(schema)
  if (!s || value === null || typeof value !== 'object') return []
  if (Array.isArray(value)) return value.flatMap((v, i) => unknownKeys(s['items'] as Schema | undefined, v, `${path}[${i}]`))
  const props = s['properties'] as Record<string, Schema> | undefined
  if (!props) return []
  const open = s['additionalProperties'] !== undefined
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => (k in props ? unknownKeys(props[k], v, `${path}.${k}`) : open ? [] : [`${path}.${k}`]))
}

function problems(schema: Schema | undefined, value: unknown, what: string): string[] {
  if (!resolveRef(schema)) return []
  const validate = validator(schema!)
  const out: string[] = []
  if (!validate(value)) out.push(...(validate.errors ?? []).map((e) => `${what}${e.instancePath} ${e.message}`))
  out.push(...unknownKeys(schema, value, what).map((k) => `${k} is not in the Swagger`))
  return out
}

export interface Captured { method: string; pathname: string; query: [string, string][]; headers: Record<string, string>; body: unknown }

export function conformance(call: Captured, answer: { status: number; body?: unknown }) {
  const hit = findOperation(call.method, call.pathname)
  const out: string[] = []
  const declaredQuery = new Set((hit.op.parameters ?? []).filter((p) => p.in === 'query').map((p) => p.name))
  for (const [name] of call.query) if (!declaredQuery.has(name)) out.push(`query ${name} is not declared by ${hit.method} ${hit.path}`)
  for (const p of (hit.op.parameters ?? []).filter((x) => x.in === 'header' && x.required)) {
    if (!call.headers[p.name.toLowerCase()]) out.push(`header ${p.name} is required by ${hit.method} ${hit.path}`)
  }
  // A GET must not carry the CSRF header (it is for state-changing routes).
  if (call.method === 'GET' && call.headers['x-csrf-token']) out.push('GET sent X-CSRF-Token')
  const bodyParam = (hit.op.parameters ?? []).find((p) => p.in === 'body')
  if (bodyParam) {
    if (call.body === undefined) out.push(`${hit.method} ${hit.path} needs a body`)
    else out.push(...problems(bodyParam.schema, call.body, 'request'))
  } else if (call.body !== undefined) out.push(`${hit.method} ${hit.path} takes no body`)
  const response = hit.op.responses?.[String(answer.status)]
  if (!response) out.push(`${hit.method} ${hit.path} declares no ${answer.status} answer`)
  else if (response.schema && answer.body !== undefined) out.push(...problems(response.schema, answer.body, `answer ${answer.status}`))
  else if (response.schema) out.push(`${answer.status} should carry a body`)
  return { swaggerPath: hit.path, problems: out }
}

/** Replaces fetch: records each request and answers with what `reply` queued. */
export function stubServer() {
  const calls: Captured[] = []
  const answers: { status: number; body?: unknown }[] = []
  rs.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(new URL(String(input), 'http://localhost/'), init)
    const url = new URL(req.url)
    const text = await req.text()
    calls.push({
      method: req.method,
      pathname: decodeURIComponent(url.pathname),
      query: [...url.searchParams.entries()],
      headers: Object.fromEntries([...new Headers(init?.headers ?? req.headers).entries()]),
      body: text ? JSON.parse(text) : undefined,
    })
    const a = answers.shift() ?? { status: 200, body: {} }
    return a.body === undefined ? new Response(null, { status: a.status }) : new Response(JSON.stringify(a.body), { status: a.status, headers: { 'content-type': a.status >= 400 ? 'application/problem+json' : 'application/json' } })
  })
  return { calls, reply: (status: number, body?: unknown) => void answers.push({ status, ...(body !== undefined ? { body } : {}) }) }
}

export const client = () => createApiClient({ mfe: 'signup' })
