import type { ReactNode } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../shared/constants/app'
import { ExternalLink } from '../../presentation/components/ExternalLink'
import { link } from '../../presentation/components/styles'
import { useSignupServices } from '../../presentation/features/services'
import logo from '../styles/logo.png'

/** The brand block at the top, as the sign-in page's: the logo and the BCBP / SOLUTIONS logotype. */
function Brand() {
  return (
    <div className="mx-auto flex w-full max-w-[560px] items-center gap-3 px-4 pb-2 pt-8">
      <img src={logo} alt="" aria-hidden="true" width={64} height={64} className="h-16 w-16 object-contain mix-blend-multiply" />
      {/* The logotype is exempt from text contrast (WCAG 1.4.3): its pink stays the brand's. */}
      <div className="leading-none" data-logotype>
        <p className="text-[1.65rem] font-extrabold tracking-wide text-[#1a1a2e]">BCBP</p>
        <p className="mt-1 text-sm font-semibold tracking-[0.28em] text-[#ff2d9a]">SOLUTIONS</p>
      </div>
    </div>
  )
}

/** Logo on top, the page column, and the legal footer (LLD §3). Framed, the footer goes: the sign-in page has it. */
export function SignupLayout({ children }: { children: ReactNode }) {
  const t = useT(APP_ID)
  const { options, browser } = useSignupServices()
  // Framed by the sign-in page: its own links leave the frame.
  const embedded = browser.embedded()
  const target = embedded ? '_top' : undefined
  if (embedded)
    return (
      <div className="min-h-dvh bg-transparent text-aura-text">
        <Brand />
        {children}
      </div>
    )
  return (
    <div className="flex min-h-dvh flex-col bg-aura-canvas text-aura-text">
      <header>
        <Brand />
      </header>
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
