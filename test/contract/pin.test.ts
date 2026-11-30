// The vendored Swagger files are what the contract tests trust: they must be exactly what docs/api/PIN.json
// says, so a hand edit cannot make a wrong adapter pass. To follow the services, read the diff
// (`npm run contracts:check`), update the adapter and fixtures, then `npm run contracts:pin`.
// The tripwires pin the gaps the LLD lists (§16 #1, #5, #20) and the limits (§15): when a service closes a
// gap or a limit drifts, the test fails loudly so the page can follow.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from '@rstest/core'
import { API_DIR, bff, loadDoc } from './harness'
import { LIMITS } from '../../src/domain/rules/signup-rules'
import { sessionAnswer } from './fixtures'

const pin = JSON.parse(readFileSync(join(API_DIR, 'PIN.json'), 'utf8')) as { pinnedOn: string; files: Record<string, string> }
type Props = Record<string, { maxLength?: number; enum?: string[] }>
const props = (doc: ReturnType<typeof loadDoc>, name: string) => (doc.definitions[name] as { properties: Props }).properties

describe('pinned Swagger', () => {
  it('has exactly the files the contract needs', () => {
    expect(Object.keys(pin.files).sort()).toEqual(['iam-org-membership.yaml', 'iam-realm-provisioner.yaml', 'signup-bff.swagger.yaml'])
    expect(readdirSync(API_DIR).filter((f) => f.endsWith('.yaml')).sort()).toEqual(Object.keys(pin.files).sort())
  })
  it.each(Object.entries(pin.files))('%s matches its pinned SHA-256', (file, sha) => {
    expect(createHash('sha256').update(readFileSync(join(API_DIR, file))).digest('hex')).toBe(sha)
  })
  it('records when it was pinned', () => expect(pin.pinnedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/))
})

describe('known gaps in the pinned BFF Swagger (a failure means bff-signup fixed one: use it, update the notes and this test)', () => {
  it('#1 no `slug` in any completed answer', () => {
    for (const name of ['http.TrialSignupResponse', 'http.PaidSignupResponse', 'http.StatusResponse']) expect(Object.keys(props(bff, name))).not.toContain('slug')
  })
  it('#5 slug_rules carries no reserved words', () => {
    expect(Object.keys(props(bff, 'domain.SlugRules')).sort()).toEqual(['max', 'min', 'pattern'])
  })
  it('#20 is already closed: email_verification_sent is in both completed answers', () => {
    expect(Object.keys(props(bff, 'http.TrialSignupResponse'))).toContain('email_verification_sent')
    expect(Object.keys(props(bff, 'http.PaidSignupResponse'))).toContain('email_verification_sent')
  })
  it('SB-3 is the only route that needs no CSRF token, SB-1 sets the cookie', () => {
    const post = Object.entries(bff.paths).flatMap(([p, i]) => (i.post ? [p] : []))
    for (const p of post) expect((bff.paths[p]!.post!.parameters ?? []).some((x) => x.name === 'X-CSRF-Token')).toBe(true)
    expect(bff.paths['/{signup_id}/status']!.get!.parameters?.some((x) => x.name === 'X-CSRF-Token')).toBe(false)
  })
})

describe('limits tripwire: the page and the BFF must stay within what IAM accepts (LLD §6.5, §15)', () => {
  const rp = loadDoc('iam-realm-provisioner.yaml')
  const trial = props(rp, 'http.provisionTrialRequest')
  const direct = props(rp, 'http.provisionDirectRequest')
  const slugMax = sessionAnswer.slug_rules.max
  it.each([['trial', trial], ['direct', direct]] as const)('RP %s accepts the page\'s lengths', (_n, p) => {
    expect(p.tenant_slug!.maxLength).toBeGreaterThanOrEqual(slugMax)
    expect(p.tenant_name!.maxLength).toBeGreaterThanOrEqual(LIMITS.companyMax)
    expect(p.admin_name!.maxLength).toBeGreaterThanOrEqual(LIMITS.nameMax)
    expect(p.admin_email!.maxLength).toBeGreaterThanOrEqual(LIMITS.emailMax)
  })
  it('RP terms version ≤ 32 and the session fixture fits', () => {
    const terms = (rp.definitions['http.termsAcceptanceRequest'] as { properties: Props }).properties
    expect(terms.version!.maxLength).toBe(32)
    expect(sessionAnswer.current_terms_version.length).toBeLessThanOrEqual(32)
  })
  it('the BFF plan enum equals O&M\'s tenant plan enum, and SB-1 fixture codes are in it', () => {
    const om = loadDoc('iam-org-membership.yaml')
    const plans = (bff.definitions['domain.Plan'] as { enum: string[] }).enum
    expect(plans).toEqual((om.definitions['domain.TenantPlan'] as { enum: string[] }).enum)
    for (const p of sessionAnswer.plans) expect(plans).toContain(p.code)
  })
})
