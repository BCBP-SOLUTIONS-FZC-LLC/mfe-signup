// The `signup` message namespace for the SDK's i18n (`useT(APP_ID)`). English only at first; t() falls
// back to it, then to the key, for any other locale. Chrome is in locales/en.json; each state family adds
// locales/en/<family>.json with keys prefixed by the family (LLD §9.1).
import { registerNamespace } from '@bcbp-solutions-fzc-llc/frontend-sdk/i18n'
import { APP_ID } from '../../shared/constants/app'
import chrome from './locales/en.json'
import outcomes from './locales/en/outcomes.json'

const en: Record<string, string> = { ...chrome, ...outcomes }

export function registerSignupMessages(): void {
  registerNamespace(APP_ID, async (locale) => (locale.split('-')[0] === 'en' ? en : {}))
}
