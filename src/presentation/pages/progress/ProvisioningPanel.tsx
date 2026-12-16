import { useEffect, useState } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../../shared/constants/app'
import { useFocusOnMount } from '../../../shared/hooks/useFocusOnMount'
import { Spinner } from '../../components/Spinner'
import { heading } from '../../components/styles'

/** A1.3: copy over time (LLD §7.5): 0–10 s, then "a little longer", after 60 s "you can close this page". */
export function ProvisioningPanel({ email, longerAfterMs = 10_000, closeAfterMs = 60_000 }: { email: string; longerAfterMs?: number; closeAfterMs?: number }) {
  const t = useT(APP_ID)
  const ref = useFocusOnMount<HTMLHeadingElement>()
  const [phase, setPhase] = useState(0)
  useEffect(() => {
    const a = setTimeout(() => setPhase(1), longerAfterMs)
    const b = setTimeout(() => setPhase(2), closeAfterMs)
    return () => {
      clearTimeout(a)
      clearTimeout(b)
    }
  }, [longerAfterMs, closeAfterMs])
  return (
    <div className="flex items-start gap-3" role="status">
      <Spinner />
      <div className="flex flex-col gap-1">
        <h2 ref={ref} tabIndex={-1} className={heading}>
          {t('progress.provisioning.title')}
        </h2>
        {phase === 1 ? <p className="text-sm text-aura-muted">{t('progress.provisioning.longer')}</p> : null}
        {phase === 2 ? <p className="text-sm text-aura-muted">{t('progress.provisioning.close', { email })}</p> : null}
      </div>
    </div>
  )
}
