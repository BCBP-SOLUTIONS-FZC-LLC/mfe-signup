// A Swagger-shaped stand-in for bff-signup (LLD §14.1), as a pure function so a test can check every answer
// against the vendored Swagger. Scenarios: default | provisioning | slug-taken | email-unavailable |
// rate-limited-ip | rate-limited-email | session-expired | failed | paid | paid-3ds | charge-expired |
// payment-declined | unavailable.
export type Scenario = string

export interface MockRequest {
  method: string
  path: string
  headers: Record<string, string | undefined>
  body?: unknown
}
export interface MockResponse {
  status: number
  headers: Record<string, string>
  body?: unknown
}

interface Signup {
  slugTaken: boolean
  polls: number
  threeDsDone: boolean
  slug?: string
  email?: string
}

export interface MockState {
  sessions: Map<string, { csrf: string; signup: Signup }>
  seq: number
}
export const newState = (): MockState => ({ sessions: new Map(), seq: 0 })

const BASE = '/api/v1/signup'
const problem = (status: number, errorCode: string, path: string, extra: Record<string, unknown> = {}) => ({
  status,
  body: { type: 'about:blank', title: errorCode, status, errorCode, instance: path, traceId: `mock-trace-${status}`, timestamp: new Date().toISOString(), ...extra },
  headers: { 'content-type': 'application/problem+json' },
})
const json = (status: number, body: unknown, headers: Record<string, string> = {}): MockResponse => ({ status, body, headers: { 'content-type': 'application/json', ...headers } })

const PLANS = [
  { code: 'starter', name: 'Starter', trial_days: 14 },
  { code: 'pro', name: 'Pro', trial_days: 14 },
  { code: 'enterprise', name: 'Enterprise', trial_days: 14 },
]

export function handle(req: MockRequest, state: MockState, scenario: Scenario): MockResponse {
  const common = { 'cache-control': 'no-store' }
  const out = (r: MockResponse): MockResponse => ({ ...r, headers: { ...common, ...r.headers } })
  const path = req.path.split('?')[0]!
  if (!path.startsWith(BASE)) return out({ status: 404, headers: {} })
  const route = path.slice(BASE.length)

  if (req.method === 'GET' && route === '/session') {
    if (scenario === 'rate-limited-ip') return out(problem(429, 'RATE_LIMITED', path, { scope: 'ip', retry_after_seconds: 20 }))
    if (scenario === 'unavailable') return out(problem(503, 'DEPENDENCY_UNAVAILABLE', path))
    const id = `su_${++state.seq}`
    const csrf = `csrf_${state.seq}`
    state.sessions.set(id, { csrf, signup: { slugTaken: scenario === 'slug-taken', polls: 0, threeDsDone: false } })
    return out(
      json(
        200,
        {
          signup_id: id,
          csrf_token: csrf,
          captcha: { provider: 'turnstile', site_key: '1x00000000000000000000AA' },
          plans: PLANS,
          password_policy: { min_length: 12, max_length: 128, require_classes: 3, not_email: true },
          slug_rules: { min: 3, max: 30, pattern: '^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$' },
          current_terms_version: '2026-11',
        },
        { 'set-cookie': `sbff_sid=${id}; HttpOnly; Secure; SameSite=Strict; Path=${BASE}` },
      ),
    )
  }

  const sid = /sbff_sid=([^;]+)/.exec(req.headers.cookie ?? '')?.[1]
  const session = sid ? state.sessions.get(sid) : undefined
  if (!session || scenario === 'session-expired') return out(problem(401, 'SESSION_EXPIRED', path))

  const isPost = req.method === 'POST'
  if (isPost && req.headers['x-csrf-token'] !== session.csrf) return out(problem(403, 'CSRF_INVALID', path))
  const body = (req.body ?? {}) as Record<string, unknown>
  const s = session.signup

  const status = /^\/([^/]+)\/status$/.exec(route)
  if (req.method === 'GET' && status) {
    if (status[1] !== sid) return out(problem(404, 'SIGNUP_NOT_FOUND', path))
    s.polls++
    if (scenario === 'failed') return out(json(200, { signup_id: sid, status: 'failed' }))
    if (scenario === 'slug-taken-late' && !s.slug?.endsWith('-2')) return out(json(200, { signup_id: sid, status: 'action_required', action: 'choose_slug', message: 'That address is taken.' }))
    if (s.polls < 3) return out(json(200, { signup_id: sid, status: 'provisioning', poll_after_ms: 1000 }))
    return out(json(200, { signup_id: sid, status: 'completed' }))
  }

  const slug = /^\/([^/]+)\/slug$/.exec(route)
  if (isPost && slug) {
    if (slug[1] !== sid) return out(problem(404, 'SIGNUP_NOT_FOUND', path))
    if (typeof body.slug !== 'string') return out(problem(400, 'VALIDATION_FAILED', path, { validationErrors: [{ field: 'slug', message: 'is required' }] }))
    if (body.slug.startsWith('taken')) return out(problem(409, 'SLUG_TAKEN', path, { suggestions: [`${body.slug}-1`, `${body.slug}-2`], message: 'That address is taken.' }))
    s.slugTaken = false
    s.slug = body.slug
    return out(json(201, { signup_id: sid, status: 'completed', next: 'check_email', email_verification_sent: true }))
  }

  if (isPost && (route === '/trial' || route === '/paid')) {
    const paid = route === '/paid'
    if (paid && !['paid', 'paid-3ds', 'charge-expired', 'payment-declined'].includes(scenario)) return out({ status: 404, headers: {} })
    if (typeof body.captcha_token !== 'string' || body.captcha_token === '') return out(problem(403, 'CAPTCHA_FAILED', path))
    for (const f of ['company_name', 'admin_name', 'admin_email', 'password', 'plan', 'terms_version'])
      if (typeof body[f] !== 'string' || body[f] === '') return out(problem(400, 'VALIDATION_FAILED', path, { validationErrors: [{ field: f, message: 'is required' }] }))
    if (body.terms_version !== '2026-11') return out(problem(409, 'INVALID_STATE', path, { current_version: '2026-11' }))
    if (scenario === 'email-unavailable') return out(problem(409, 'EMAIL_UNAVAILABLE', path))
    if (scenario === 'trial-not-eligible') return out(problem(409, 'TRIAL_NOT_ELIGIBLE', path))
    if (scenario === 'rate-limited-ip') return out(problem(429, 'RATE_LIMITED', path, { scope: 'ip', retry_after_seconds: 20 }))
    if (scenario === 'rate-limited-email') return out(problem(429, 'RATE_LIMITED', path, { scope: 'email', retry_after_seconds: 20 }))
    if (scenario === 'unavailable') return out(problem(503, 'DEPENDENCY_UNAVAILABLE', path))
    if (scenario === 'details-changed') return out(problem(409, 'INVALID_STATE', path, { reason: 'details_changed' }))
    if (s.slugTaken || (typeof body.slug === 'string' && body.slug.startsWith('taken')))
      return out(problem(409, 'SLUG_TAKEN', path, { signup_id: sid, suggestions: [`${String(body.slug)}-1`, `${String(body.slug)}-2`], message: 'That address is taken.' }))
    if (paid) {
      if (scenario === 'payment-declined') return out(problem(422, 'PAYMENT_DECLINED', path, { decline_reason: 'insufficient_funds' }))
      if (scenario === 'charge-expired') return out(problem(410, 'CHARGE_EXPIRED', path))
      if (scenario === 'paid-3ds' && !s.threeDsDone) {
        s.threeDsDone = true
        return out(json(202, { signup_id: sid, status: 'payment_action_required', action: { type: '3ds', client_secret: 'pi_mock_secret' }, expires_at: new Date(Date.now() + 15 * 60_000).toISOString() }))
      }
    }
    s.slug = typeof body.slug === 'string' ? body.slug : undefined
    s.email = typeof body.admin_email === 'string' ? body.admin_email : undefined
    if (scenario === 'provisioning' || scenario === 'slug-taken-late') return out(json(202, { signup_id: sid, status: 'provisioning', poll_after_ms: 1000 }))
    return out(json(201, { signup_id: sid, status: 'completed', next: paid ? 'sign_in' : 'check_email', email_verification_sent: true }))
  }

  return out({ status: 404, headers: {} })
}
