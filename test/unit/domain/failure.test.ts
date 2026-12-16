import { expect, it } from '@rstest/core'
import { SignupFailure } from '../../../src/domain/entities/SignupOutcome'

it('SignupFailure carries the classified outcome and trace id', () => {
  const f = new SignupFailure({ kind: 'unavailable' }, 'tr-1')
  expect(f).toBeInstanceOf(Error)
  expect(f).toMatchObject({ name: 'SignupFailure', message: 'unavailable', outcome: { kind: 'unavailable' }, traceId: 'tr-1' })
})
