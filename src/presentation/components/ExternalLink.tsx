import type { ReactNode } from 'react'
import { link } from './styles'

/** An outbound link from validated config: new tab, no opener, no referrer. */
export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={link}>
      {children}
    </a>
  )
}
