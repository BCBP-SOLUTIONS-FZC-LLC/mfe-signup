// A1.6–A1.10 (LLD §8.2). One neutral text for A1.7 (anti-enumeration).
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { RateLimitScope } from '../../../domain/entities/types'
import type { StartAgainCause, TryAgainCause } from '../../../domain/machine/signupMachine'
import { APP_ID } from '../../../shared/constants/app'
import { useFocusOnMount } from '../../../shared/hooks/useFocusOnMount'
import { Countdown, useRemainingMs } from '../../components/Countdown'
import { ProblemDetails } from '../../components/ProblemDetails'
import { btnOutline, btnPrimary, heading } from '../../components/styles'
import { useSignupServices } from '../../features/services'

function Heading({ text }: { text: string }) {
  const ref = useFocusOnMount<HTMLHeadingElement>()
  return (
    <h2 ref={ref} tabIndex={-1} className={heading}>
      {text}
    </h2>
  )
}

/** A1.6 */
export function StartAgainPanel({ cause, onStartAgain }: { cause: StartAgainCause; onStartAgain(): void }) {
  const t = useT(APP_ID)
  return (
    <div className="flex flex-col gap-3">
      <Heading text={t('outcomes.startAgain.title')} />
      <p className="text-sm">{t(cause === 'attempts' ? 'outcomes.startAgain.attempts' : 'outcomes.startAgain.body')}</p>
      {cause === 'failed' ? <p className="text-sm text-aura-muted">{t('outcomes.startAgain.failed')}</p> : null}
      <div>
        <button type="button" className={btnPrimary} onClick={onStartAgain}>
          {t('outcomes.startAgain.action')}
        </button>
      </div>
    </div>
  )
}

/** A1.7 */
export function EmailUnavailablePanel({ onDifferentEmail }: { onDifferentEmail(): void }) {
  const t = useT(APP_ID)
  const { options, browser } = useSignupServices()
  return (
    <div className="flex flex-col gap-3">
      <Heading text={t('outcomes.emailUnavailable')} />
      <p className="text-sm">{t('outcomes.email.body')}</p>
      <div className="flex flex-wrap gap-3">
        <a className={btnOutline} href={options.signInUrl} target={browser.embedded() ? '_top' : undefined}>
          {t('common.signIn')}
        </a>
        <button type="button" className={btnPrimary} onClick={onDifferentEmail}>
          {t('outcomes.email.other')}
        </button>
      </div>
    </div>
  )
}

/** A1.8 */
export function ChangedDetailsPanel({ originalEmail, onStartAgain }: { originalEmail?: string; onStartAgain(): void }) {
  const t = useT(APP_ID)
  return (
    <div className="flex flex-col gap-3">
      <Heading text={t('outcomes.detailsChanged')} />
      <p className="text-sm">{t('outcomes.changed.body', { email: originalEmail ?? t('outcomes.changed.yourEmail') })}</p>
      <div>
        <button type="button" className={btnPrimary} onClick={onStartAgain}>
          {t('outcomes.startAgain.action')}
        </button>
      </div>
    </div>
  )
}

/** A1.9: a live countdown; Try again is enabled at zero. */
export function WaitPanel({ scope, until, onRetry }: { scope: RateLimitScope; until: number; onRetry(): void }) {
  const t = useT(APP_ID)
  const remaining = useRemainingMs(until)
  const minutes = Math.max(1, Math.ceil(remaining / 60_000))
  return (
    <div className="flex flex-col gap-3">
      <Heading text={t('outcomes.rateLimited')} />
      <p className="text-sm">{scope === 'ip' ? t('outcomes.wait.ip', { minutes }) : t(`outcomes.wait.${scope}`)}</p>
      <p className="text-sm text-aura-muted">
        <Countdown remainingMs={remaining} />
      </p>
      <div>
        <button type="button" className={btnPrimary} disabled={remaining > 0} onClick={onRetry}>
          {t('outcomes.wait.retry')}
        </button>
      </div>
    </div>
  )
}

const BODY: Record<TryAgainCause, string> = {
  session: 'outcomes.try.body.session',
  csrf: 'outcomes.try.body.csrf',
  unexpected: 'outcomes.try.body.unexpected',
  'invalid-state': 'outcomes.try.body.invalidState',
}

/** A1.10 */
export function TryAgainPanel({ cause, traceId, onTryAgain }: { cause: TryAgainCause; traceId?: string; onTryAgain(): void }) {
  const t = useT(APP_ID)
  return (
    <div className="flex flex-col gap-3">
      <Heading text={t('errors.heading')} />
      <p className="text-sm">{t(BODY[cause])}</p>
      <ProblemDetails traceId={traceId} />
      <div>
        <button type="button" className={btnPrimary} onClick={onTryAgain}>
          {t('common.tryAgain')}
        </button>
      </div>
    </div>
  )
}
