import { createTestPlatform } from '@bcbp-solutions-fzc-llc/frontend-sdk/testing'
import { registerSignupMessages } from '../../src/infrastructure/configuration/messages'

/** A fresh SDK runtime (createTestPlatform) with this app's messages registered again. */
/** The page's identity, as bootstrap sets it (domain iam, service signup). */
export const SIGNUP_IDENTITY = { serviceName: 'signup', domain: 'iam', environment: 'test', buildVersion: '0.0.0-test' } as never

export function startPlatform(o: Parameters<typeof createTestPlatform>[0] = {}) {
  const platform = createTestPlatform({ identity: SIGNUP_IDENTITY, ...o })
  registerSignupMessages()
  return platform
}
