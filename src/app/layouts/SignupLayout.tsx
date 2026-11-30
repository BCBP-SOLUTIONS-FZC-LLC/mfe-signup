import type { ReactNode } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../shared/constants/app'
import { ExternalLink } from '../../presentation/components/ExternalLink'
import { link } from '../../presentation/components/styles'
import { useSignupServices } from '../../presentation/features/services'

/** Brand header, the page column and the legal footer (LLD §3). */
export function SignupLayout({ children }: { children: ReactNode }) {
  const t = useT(APP_ID)
  const { options, browser } = useSignupServices()
  // Framed by the sign-in page: that page already has the brand and the sign-in link, and links must leave the frame.
  const embedded = browser.embedded()
  const target = embedded ? '_top' : undefined
  if (embedded) return <div className="min-h-dvh bg-transparent text-aura-text">{children}</div>
  return (
    <div className="flex min-h-dvh flex-col bg-aura-canvas text-aura-text">
      <header className="p-4 font-semibold">{t('layout.brand')}</header>
      <div className="flex-1">{children}</div>
      <footer className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4 text-sm text-aura-muted">
        <span>
          {t('layout.alreadyHave')}{' '}
          <a className={link} href={options.signInUrl} target={target}>
            {t('common.signIn')}
          </a>
        </span>
        {options.helpUrl ? <ExternalLink href={options.helpUrl}>{t('layout.help')}</ExternalLink> : null}
        {options.privacyUrl ? <ExternalLink href={options.privacyUrl}>{t('layout.privacy')}</ExternalLink> : null}
      </footer>
    </div>
  )
}
