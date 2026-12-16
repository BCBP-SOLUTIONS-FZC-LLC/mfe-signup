import { useState } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../shared/constants/app'
import { useSignupServices } from '../features/services'
import { btnOutline } from './styles'

/** "Copy details": the trace id to quote to support (LLD §8.2). */
export function ProblemDetails({ traceId }: { traceId?: string }) {
  const t = useT(APP_ID)
  const { browser } = useSignupServices()
  const [copied, setCopied] = useState(false)
  if (!traceId) return null
  return (
    <div className="flex flex-col items-start gap-2 text-sm text-aura-muted">
      <span>{t('common.reference', { traceId })}</span>
      <button
        type="button"
        className={btnOutline}
        onClick={() => {
          void browser.copy(traceId).then(setCopied)
        }}
      >
        {copied ? t('common.copied') : t('common.copyDetails')}
      </button>
    </div>
  )
}
