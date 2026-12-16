import { useEffect, useState } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../../shared/constants/app'
import { useFocusOnMount } from '../../../shared/hooks/useFocusOnMount'
import { Spinner } from '../../components/Spinner'
import { heading } from '../../components/styles'

/** A1.2: "Creating your workspace…"; after 10 s "Still working…". */
export function SubmittingPanel({ slowAfterMs = 10_000 }: { slowAfterMs?: number }) {
  const t = useT(APP_ID)
  const ref = useFocusOnMount<HTMLHeadingElement>()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), slowAfterMs)
    return () => clearTimeout(id)
  }, [slowAfterMs])
  return (
    <div className="flex items-center gap-3" role="status">
      <Spinner />
      <div>
        <h2 ref={ref} tabIndex={-1} className={heading}>
          {t('progress.submitting.title')}
        </h2>
        {slow ? <p className="text-sm text-aura-muted">{t('progress.submitting.slow')}</p> : null}
      </div>
    </div>
  )
}
