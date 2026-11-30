import { useOnlineStatus, useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { SignupMode } from '../../../domain/entities/types'
import { APP_ID } from '../../../shared/constants/app'
import { btnPrimary } from '../../components/styles'

/** The submit button: disabled while offline or while a call is in flight or a retry delay runs. */
export function SubmitBar({ mode, disabled }: { mode: SignupMode; disabled?: boolean }) {
  const t = useT(APP_ID)
  const online = useOnlineStatus()
  return (
    <div className="flex flex-col gap-2">
      <button type="submit" className={btnPrimary} disabled={!online || disabled}>
        {t(mode === 'paid' ? 'form.submit.paid' : 'form.submit.trial')}
      </button>
      {!online ? <p className="text-sm text-aura-muted">{t('common.offline')}</p> : null}
    </div>
  )
}
