// A1.4 Choose another address (LLD §7.4, §8.2).
import { useState, type FormEvent } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { SlugRules } from '../../../domain/entities/types'
import { validateSlug } from '../../../domain/rules/signup-rules'
import { APP_ID } from '../../../shared/constants/app'
import { useFocusOnMount } from '../../../shared/hooks/useFocusOnMount'
import { btnOutline, btnPrimary, heading } from '../../components/styles'
import { useSignupServices } from '../../features/services'
import { TextField } from '../form/TextField'
import { fieldMessage } from '../form/messages'

export function ChooseSlugPanel({ rules, suggestions, message, attemptsLeft, notice, busy, onChoose }: { rules: SlugRules; suggestions: readonly string[]; message?: string; attemptsLeft: number; notice?: string; busy: boolean; onChoose(slug: string): void }) {
  const t = useT(APP_ID)
  const { options } = useSignupServices()
  const ref = useFocusOnMount<HTMLHeadingElement>()
  const [value, setValue] = useState('')
  const [error, setError] = useState<string>()
  const host = new URL(options.appBaseUrl).host
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const r = validateSlug(value, rules)
    if (!r.ok) return setError(fieldMessage(t, 'slug', r.failure))
    setError(undefined)
    onChoose(r.value)
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4" aria-busy={busy}>
      <h2 ref={ref} tabIndex={-1} className={heading}>
        {t('slug.title')}
      </h2>
      {/* The BFF's own sentence, rendered as text. */}
      <p className="text-sm text-aura-text">{message ?? t('slug.default')}</p>
      {notice ? <p role="status" className="text-sm text-aura-muted">{notice}</p> : null}
      {suggestions.length > 0 ? (
        <div role="group" aria-label={t('slug.chips')} className="flex flex-wrap gap-2">
          {suggestions.map((s) => (
            <button key={s} type="button" className={btnOutline} disabled={busy} aria-label={`${host}${options.workspacePathPrefix}${s}`} onClick={() => onChoose(s)}>
              {s}
            </button>
          ))}
        </div>
      ) : null}
      <TextField id="slug" label={t('slug.field')} prefix={t('form.slug.prefix', { host })} value={value} error={error} disabled={busy} onChange={setValue} onBlur={() => undefined} />
      <p className="text-sm text-aura-muted">{t('slug.tries', { n: attemptsLeft })}</p>
      <div>
        <button type="submit" className={btnPrimary} disabled={busy}>
          {busy ? t('slug.checking') : t('slug.continue')}
        </button>
      </div>
    </form>
  )
}
