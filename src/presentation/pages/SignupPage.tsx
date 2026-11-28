import { useT, useRouteTemplate } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../shared/constants/app'

/** Placeholder until the machine and screens land (steps 3-5). */
export function SignupPage() {
  useRouteTemplate('/')
  const t = useT(APP_ID)
  return (
    <main className="mx-auto max-w-[560px] p-6">
      <h1 className="text-2xl font-semibold">{t('page.title')}</h1>
    </main>
  )
}
