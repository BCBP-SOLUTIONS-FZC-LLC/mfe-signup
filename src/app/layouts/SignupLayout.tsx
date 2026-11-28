import type { ReactNode } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../shared/constants/app'

export function SignupLayout({ children }: { children: ReactNode }) {
  const t = useT(APP_ID)
  return (
    <div className="min-h-dvh bg-aura-canvas text-aura-text">
      <header className="p-4 font-semibold">{t('layout.brand')}</header>
      {children}
    </div>
  )
}
