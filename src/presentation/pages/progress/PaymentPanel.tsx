import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../../shared/constants/app'
import { useFocusOnMount } from '../../../shared/hooks/useFocusOnMount'
import { Spinner } from '../../components/Spinner'
import { heading } from '../../components/styles'

/** 3-D Secure in progress (docs/lld-deviations.md #4). */
export function PaymentPanel() {
  const t = useT(APP_ID)
  const ref = useFocusOnMount<HTMLHeadingElement>()
  return (
    <div className="flex items-start gap-3" role="status">
      <Spinner />
      <div>
        <h2 ref={ref} tabIndex={-1} className={heading}>
          {t('progress.payment.title')}
        </h2>
        <p className="text-sm text-aura-muted">{t('progress.payment.body')}</p>
      </div>
    </div>
  )
}
