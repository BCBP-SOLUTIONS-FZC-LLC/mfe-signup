import { createContext, useContext, type ReactNode } from 'react'
import type { BrowserPort } from '../../application/ports/browser'
import type { CaptchaPort } from '../../application/ports/captcha'
import type { Clock } from '../../application/ports/clock'
import type { SignupOptions } from '../../application/ports/options'
import type { PaymentPort } from '../../application/ports/payment'
import type { ProblemReader } from '../../application/ports/problems'
import type { SignupTelemetry } from '../../application/ports/telemetry'
import type { UseCases } from '../../application/use-cases'

/** Everything a screen gets from the composition root (ADR 0004): implementations are injected, never imported. */
export interface SignupServices {
  readonly useCases: UseCases
  readonly captcha: CaptchaPort
  readonly payment: PaymentPort
  readonly telemetry: SignupTelemetry
  readonly problems: ProblemReader
  readonly options: SignupOptions
  readonly browser: BrowserPort
  readonly clock: Clock
}

const Context = createContext<SignupServices | undefined>(undefined)

export function SignupServicesProvider({ value, children }: { value: SignupServices; children: ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useSignupServices(): SignupServices {
  const v = useContext(Context)
  if (!v) throw new Error('SignupServicesProvider is missing')
  return v
}
