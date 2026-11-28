import { useEffect, useRef } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../../shared/constants/app'
import { errorInk } from '../../components/styles'
import { useSignupServices } from '../../features/services'

/** The provider's card element in its own iframe, labelled by our visible label (LLD §7.6). No card data here. */
export function CardField({ onReady, error }: { onReady(complete: boolean): void; error?: string }) {
  const t = useT(APP_ID)
  const { payment } = useSignupServices()
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = host.current
    if (!el) return
    const off = payment.onChange((s) => onReady(s.complete))
    void payment.mount(el)
    return () => {
      off()
      payment.unmount()
    }
  }, [payment, onReady])
  return (
    <div className="flex flex-col gap-1">
      <span id="card-label" className="text-sm font-medium text-aura-text">
        {t('form.card.label')}
      </span>
      <div id="payment" ref={host} tabIndex={-1} aria-labelledby="card-label" className="min-h-10 rounded-lg border border-aura-border p-3" />
      {error ? <p className={`text-xs font-medium ${errorInk}`}>{error}</p> : null}
    </div>
  )
}
