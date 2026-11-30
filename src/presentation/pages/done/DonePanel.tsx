// A1.5 Check your email (trial) / Workspace ready (paid) (LLD §8.2).
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../../shared/constants/app'
import { useFocusOnMount } from '../../../shared/hooks/useFocusOnMount'
import { btnOutline, btnPrimary, heading } from '../../components/styles'
import { useSignupServices } from '../../features/services'

export interface DoneProps {
  kind: 'trial' | 'paid'
  email: string
  slug?: string
  emailVerificationSent: boolean
  onStartAgain(): void
}

export function DonePanel({ kind, email, slug, emailVerificationSent, onStartAgain }: DoneProps) {
  const t = useT(APP_ID)
  const { options, browser } = useSignupServices()
  // Framed by the sign-in page: leave the frame to sign in.
  const target = browser.embedded() ? '_top' : undefined
  const ref = useFocusOnMount<HTMLHeadingElement>()
  const workspace = slug ? `${options.appBaseUrl}${options.workspacePathPrefix}${slug}/` : undefined

  if (kind === 'paid') {
    return (
      <div className="flex flex-col gap-3">
        <h2 ref={ref} tabIndex={-1} className={heading}>
          {t('done.paid.title')}
        </h2>
        {workspace ? <p className="text-sm">{t('done.paid.body', { url: workspace })}</p> : null}
        <div>
          <a className={btnPrimary} href={workspace ?? options.signInUrl} target={target}>
            {t('done.paid.signIn')}
          </a>
        </div>
      </div>
    )
  }
  if (!emailVerificationSent) {
    return (
      <div className="flex flex-col gap-3">
        <h2 ref={ref} tabIndex={-1} className={heading}>
          {t('done.noEmail.title')}
        </h2>
        <p className="text-sm">{t('done.noEmail.body', { email })}</p>
        <div>
          <a className={btnPrimary} href={options.signInUrl} target={target}>
            {t('done.trial.goSignIn')}
          </a>
        </div>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <h2 ref={ref} tabIndex={-1} className={heading}>
        {t('done.trial.title')}
      </h2>
      <p className="text-sm">{t('done.trial.body', { email })}</p>
      <p className="text-sm text-aura-muted">{t('done.trial.spam')}</p>
      <div className="flex flex-wrap items-center gap-3">
        <a className={btnOutline} href={options.signInUrl} target={target}>
          {t('done.trial.goSignIn')}
        </a>
        <button type="button" className={btnOutline} onClick={onStartAgain}>
          {t('done.trial.wrongEmail')}
        </button>
      </div>
    </div>
  )
}
