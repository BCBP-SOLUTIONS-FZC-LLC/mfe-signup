import { afterEach, describe, expect, it, rs } from '@rstest/core'
import { compose } from '../../../src/app/providers/composition'
import { unavailablePayment } from '../../../src/infrastructure/payment/unavailable'
import { defaultOptions } from '../../fixtures/app'

afterEach(() => rs.restoreAllMocks())

describe('composition (LLD §3.2, ADR 0010)', () => {
  it('with paid sign-up off, Stripe is not wired and no third-party script is ever added', async () => {
    const append = rs.spyOn(document.head, 'appendChild')
    const s = compose(defaultOptions)
    expect(s.payment).toBe(unavailablePayment)
    await s.payment.mount(document.body)
    expect(append).not.toHaveBeenCalled()
  })
  it('paid on needs a key as well; with both it wires the Stripe adapter (its script still loads only on mount)', () => {
    const append = rs.spyOn(document.head, 'appendChild')
    expect(compose({ ...defaultOptions, paidEnabled: true }).payment).toBe(unavailablePayment)
    const s = compose({ ...defaultOptions, paidEnabled: true, stripePublishableKey: 'pk_test_x' })
    expect(s.payment).not.toBe(unavailablePayment)
    expect(append).not.toHaveBeenCalled()
  })
  it('the services are complete', () => {
    const s = compose(defaultOptions)
    expect(Object.keys(s).sort()).toEqual(['browser', 'captcha', 'clock', 'options', 'payment', 'problems', 'telemetry', 'useCases'])
  })
})
