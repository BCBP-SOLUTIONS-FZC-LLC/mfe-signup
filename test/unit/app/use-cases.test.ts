import { describe, expect, it, rs } from '@rstest/core'
import { createUseCases, type UseCaseDeps } from '../../../src/application/use-cases'
import { SignupFailure } from '../../../src/domain/entities/SignupOutcome'
import type { SubmitResult } from '../../../src/domain/entities/types'
import { problemReader } from '../../../src/infrastructure/api/problem'
import { defaultOptions } from '../../fixtures/app'
import { goodDraft, session } from '../../fixtures/domain'

const done: SubmitResult = { kind: 'completed', emailVerificationSent: true, next: 'check_email' }
function deps(over: Partial<UseCaseDeps> = {}) {
  const log: string[] = []
  const d: UseCaseDeps = {
    signup: {
      startSession: rs.fn().mockResolvedValue(session),
      submitTrial: rs.fn().mockImplementation(async () => (log.push('trial'), done)),
      submitPaid: rs.fn().mockImplementation(async () => (log.push('paid'), done)),
      getStatus: rs.fn().mockResolvedValue({ kind: 'completed' }),
      chooseSlug: rs.fn().mockResolvedValue(done),
    },
    captcha: { available: true, ready: rs.fn(), token: rs.fn().mockImplementation(async () => (log.push('captcha'), 'cap')), reset: rs.fn() },
    payment: { mount: rs.fn(), onChange: rs.fn(), createToken: rs.fn().mockImplementation(async () => (log.push('payment'), 'tok')), confirmAction: rs.fn().mockResolvedValue(true), clear: rs.fn(), unmount: rs.fn() },
    telemetry: { step: rs.fn(), failure: rs.fn(), submitStarted: rs.fn(() => ({ finish: rs.fn() })), provisioningStarted: rs.fn(() => ({ finish: rs.fn() })), captchaStarted: rs.fn(() => ({ finish: rs.fn() })) },
    problems: problemReader,
    options: defaultOptions,
    ...over,
  }
  return { d, log, uc: createUseCases(d) }
}
const paid = { ...goodDraft, mode: 'paid' as const, seats: '2', paymentReady: true }

describe('use cases', () => {
  it('paid: the card token comes first, then the CAPTCHA token, then SB-5; the CAPTCHA is reset', async () => {
    const { uc, log, d } = deps()
    await uc.submit(paid, session)
    expect(log).toEqual(['payment', 'captcha', 'paid'])
    expect(d.captcha.reset).toHaveBeenCalledTimes(1)
    expect(d.signup.submitPaid).toHaveBeenCalledWith(expect.objectContaining({ seats: 2, payment_token: 'tok', captcha_token: 'cap' }), 'csrf-1')
  })
  it('a card that cannot be tokenised is paymentIncomplete and burns no CAPTCHA token', async () => {
    const { uc, d } = deps()
    d.payment.createToken = rs.fn().mockRejectedValue(new Error('incomplete'))
    await expect(uc.submit(paid, session)).rejects.toMatchObject({ outcome: { kind: 'paymentIncomplete' } })
    expect(d.captcha.token).not.toHaveBeenCalled()
    expect(d.captcha.reset).toHaveBeenCalled()
  })
  it('a CAPTCHA failure is captchaUnavailable and nothing is sent', async () => {
    const { uc, d } = deps()
    d.captcha.token = rs.fn().mockRejectedValue(new Error('blocked'))
    await expect(uc.submit(goodDraft, session)).rejects.toBeInstanceOf(SignupFailure)
    expect(d.signup.submitTrial).not.toHaveBeenCalled()
  })
  it('a draft the rules refuse is a validation failure and nothing is sent (defence in depth)', async () => {
    const { uc, d } = deps()
    await expect(uc.submit({ ...goodDraft, adminEmail: 'nope' }, session)).rejects.toMatchObject({ outcome: { kind: 'validation' } })
    expect(d.signup.submitTrial).not.toHaveBeenCalled()
  })
  it('port failures are recorded with their reason and rethrown; an unknown throw is classified', async () => {
    const { uc, d } = deps()
    d.signup.submitTrial = rs.fn().mockRejectedValue(new SignupFailure({ kind: 'unavailable' }))
    await expect(uc.submit(goodDraft, session)).rejects.toBeInstanceOf(SignupFailure)
    expect(d.telemetry.failure).toHaveBeenCalledWith('unavailable', 'trial')
    d.signup.submitTrial = rs.fn().mockRejectedValue(new Error('boom'))
    await expect(uc.submit(goodDraft, session)).rejects.toThrow('boom')
    expect(d.telemetry.failure).toHaveBeenCalledWith('unexpected', 'trial')
  })
  it('an aborted call is not a failure', async () => {
    const { uc, d } = deps()
    d.signup.startSession = rs.fn().mockRejectedValue(new DOMException('x', 'AbortError'))
    await expect(uc.startSession()).rejects.toThrow()
    expect(d.telemetry.failure).not.toHaveBeenCalled()
  })
  it('start session, status and slug', async () => {
    const { uc, d } = deps()
    expect(await uc.startSession()).toBe(session)
    expect(d.telemetry.step).toHaveBeenCalledWith('session_started', 'trial')
    expect(await uc.getStatus('s-1')).toEqual({ kind: 'completed' })
    expect(await uc.chooseSlug(session, 'acme-two', 'trial')).toBe(done)
    expect(d.telemetry.step).toHaveBeenCalledWith('slug_submitted', 'trial')
    expect(d.telemetry.step).toHaveBeenCalledWith('completed', 'trial')
    d.signup.chooseSlug = rs.fn().mockRejectedValue(new SignupFailure({ kind: 'slugTaken', suggestions: [] }))
    await expect(uc.chooseSlug(session, 'x-y-z', 'trial')).rejects.toBeInstanceOf(SignupFailure)
    expect(d.telemetry.failure).toHaveBeenCalledWith('slug_taken', 'trial')
    expect(await uc.confirmPayment('cs')).toBe(true)
  })
})
