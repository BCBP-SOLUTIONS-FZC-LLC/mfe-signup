// SignupOptions from runtime.json (LLD §14.3). App options live in `flags` (strings, opaque to the SDK).
// An invalid optional option is dropped with a `warn`; an invalid required one is fatal. Outbound URLs
// must be exact https URLs from config (LLD §13.1).
import { getConfig, type RuntimeConfig } from '@bcbp-solutions-fzc-llc/frontend-sdk/config'
import { getLogger } from '@bcbp-solutions-fzc-llc/frontend-sdk/logging'
import type { SignupOptions } from '../../application/ports/options'
import { APP_ID } from '../../shared/constants/app'

export const FLAGS = {
  appBaseUrl: 'signup.appBaseUrl',
  paidEnabled: 'signup.paid.enabled',
  stripeKey: 'signup.stripe.publishableKey',
  termsUrl: 'signup.legal.termsUrl',
  privacyUrl: 'signup.legal.privacyUrl',
  helpUrl: 'signup.helpUrl',
  prices: 'signup.prices',
  seatsMax: 'signup.seats.max',
} as const

export const DEFAULT_APP_BASE_URL = 'https://app.bcbpsolutions.com'
export const DEFAULT_SEATS_MAX = 500

const flag = (flags: Readonly<Record<string, unknown>>, key: string): string | undefined => (typeof flags[key] === 'string' && flags[key] !== '' ? (flags[key] as string) : undefined)

/** http is allowed only where the SDK itself allows it for auth.signInUrl: local, dev and test. */
const HTTP_ENVIRONMENTS: readonly string[] = ['local', 'dev', 'test']
const schemeOk = (protocol: string, environment?: string) => protocol === 'https:' || (protocol === 'http:' && HTTP_ENVIRONMENTS.includes(environment ?? ''))

/** An exact https origin (no path), else undefined. `environment` lets local, dev and test use http. */
export function exactHttpsOrigin(value: string, environment?: string): string | undefined {
  try {
    const u = new URL(value)
    return schemeOk(u.protocol, environment) && u.origin === value ? u.origin : undefined
  } catch {
    return undefined
  }
}

/** An https URL with no credentials or fragment; `{version}` may stand in the template. */
export function httpsUrl(value: string, environment?: string): boolean {
  try {
    const u = new URL(value.replace('{version}', 'x'))
    return schemeOk(u.protocol, environment) && u.username === '' && u.password === '' && u.hash === ''
  } catch {
    return false
  }
}

/** `code=label;code=label` → map; malformed pairs are dropped. */
export function parsePrices(value: string | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  for (const pair of (value ?? '').split(';')) {
    const i = pair.indexOf('=')
    if (i > 0 && pair.slice(i + 1).trim() !== '') out[pair.slice(0, i).trim()] = pair.slice(i + 1).trim()
  }
  return out
}

export function readSignupOptions(cfg: RuntimeConfig = getConfig()): SignupOptions {
  const log = getLogger({ mfe: APP_ID })
  const flags = cfg.flags ?? {}
  const drop = (key: string, why: string) => log.warn('sign-up option ignored', { flag: key, reason: why })

  const baseRaw = flag(flags, FLAGS.appBaseUrl) ?? DEFAULT_APP_BASE_URL
  const env = cfg.environment
  const appBaseUrl = exactHttpsOrigin(baseRaw, env)
  if (!appBaseUrl) throw new Error(`${FLAGS.appBaseUrl} must be an exact https origin`)
  const signInUrl = cfg.auth.signInUrl
  if (!signInUrl || !httpsUrl(signInUrl, env)) throw new Error('auth.signInUrl must be an https URL')

  const optionalUrl = (key: string): string | undefined => {
    const v = flag(flags, key)
    if (v === undefined) return undefined
    if (!httpsUrl(v, env)) return drop(key, 'not an https URL'), undefined
    return v
  }
  const termsTemplate = optionalUrl(FLAGS.termsUrl)
  if (termsTemplate === undefined) log.warn('terms URL is not configured', { flag: FLAGS.termsUrl })

  const stripeRaw = flag(flags, FLAGS.stripeKey)
  const stripePublishableKey = stripeRaw && /^pk_(live|test)_[A-Za-z0-9]+$/.test(stripeRaw) ? stripeRaw : undefined
  if (stripeRaw && !stripePublishableKey) drop(FLAGS.stripeKey, 'not a publishable key')

  const seatsRaw = flag(flags, FLAGS.seatsMax)
  const seatsParsed = seatsRaw === undefined ? DEFAULT_SEATS_MAX : Number(seatsRaw)
  const seatsMax = Number.isInteger(seatsParsed) && seatsParsed >= 1 && seatsParsed <= 1000 ? seatsParsed : (drop(FLAGS.seatsMax, 'not an integer 1-1000'), DEFAULT_SEATS_MAX)

  return {
    paidEnabled: flag(flags, FLAGS.paidEnabled) === 'true' && stripePublishableKey !== undefined,
    stripePublishableKey,
    appBaseUrl,
    workspacePathPrefix: cfg.auth.workspacePathPrefix,
    signInUrl,
    termsUrl: (version) => (termsTemplate ? termsTemplate.replace('{version}', encodeURIComponent(version ?? '')) : undefined),
    privacyUrl: optionalUrl(FLAGS.privacyUrl),
    helpUrl: optionalUrl(FLAGS.helpUrl),
    seatsMax,
    staticPrices: parsePrices(flag(flags, FLAGS.prices)),
  }
}
