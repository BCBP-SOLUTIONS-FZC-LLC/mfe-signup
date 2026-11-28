import type { ReactNode } from 'react'
import { errorInk } from './styles'

/** A visible label, helper and error linked with aria-describedby (LLD §9.2). `children` gets the ids it needs. */
export function Field({ id, label, helper, error, children }: { id: string; label: string; helper?: string; error?: string; children: (a: { id: string; describedBy?: string; invalid: boolean }) => ReactNode }) {
  const describedBy = [helper ? `${id}-help` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-aura-text">
        {label}
      </label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {helper ? (
        <p id={`${id}-help`} className="text-xs text-aura-muted">
          {helper}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-err`} className={`text-xs font-medium ${errorInk}`}>
          {error}
        </p>
      ) : null}
    </div>
  )
}
