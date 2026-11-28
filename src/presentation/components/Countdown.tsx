import { useEffect, useState } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../shared/constants/app'
import { useSignupServices } from '../features/services'

/** Whole minutes left (rounded up) until `until`; ticks each second, announces nothing itself (LLD §9.2). */
export function useRemainingMs(until: number): number {
  const { clock } = useSignupServices()
  const [now, setNow] = useState(clock.now())
  useEffect(() => {
    const id = setInterval(() => setNow(clock.now()), 1000)
    return () => clearInterval(id)
  }, [clock])
  return Math.max(0, until - now)
}

export function Countdown({ remainingMs }: { remainingMs: number }) {
  const t = useT(APP_ID)
  const minutes = Math.max(1, Math.ceil(remainingMs / 60_000))
  return <span>{remainingMs > 0 ? t('outcomes.wait.countdown', { minutes }) : null}</span>
}
