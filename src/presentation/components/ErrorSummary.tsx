import { useEffect, useRef } from 'react'
import { errorInk } from './styles'

export interface SummaryItem {
  readonly fieldId: string
  readonly message: string
}

/** Lists each problem as a link to its field; takes focus when it appears with errors (LLD §8.1, §9.2). */
export function ErrorSummary({ title, items, focusKey }: { title: string; items: readonly SummaryItem[]; focusKey: unknown }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (items.length > 0) ref.current?.focus()
    // Focus again only when a new submit produced a new set (focusKey), not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey])
  if (items.length === 0) return null
  return (
    <div ref={ref} tabIndex={-1} role="alert" className={`rounded-lg border border-red-600 p-3 outline-none ${errorInk}`}>
      <p className="font-semibold">{title}</p>
      <ul className="mt-1 list-disc ps-5 text-sm">
        {items.map((i) => (
          <li key={i.fieldId}>
            <a
              href={`#${i.fieldId}`}
              className="underline"
              onClick={(e) => {
                e.preventDefault()
                document.getElementById(i.fieldId)?.focus()
              }}
            >
              {i.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
