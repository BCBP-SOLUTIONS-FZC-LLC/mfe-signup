import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { Plan } from '../../../domain/entities/types'
import { labelClass } from '../../components/styles'
import { APP_ID } from '../../../shared/constants/app'

/** Plan cards as a native radio group: arrow keys move the choice (LLD §9.2). Prices only from static copy. */
export function PlanPicker({ plans, value, onChange, prices, disabled }: { plans: readonly Plan[]; value: string; onChange(code: string): void; prices: Readonly<Record<string, string>>; disabled?: boolean }) {
  const t = useT(APP_ID)
  return (
    <fieldset id="plan" tabIndex={-1} className="flex flex-col gap-2 outline-none" disabled={disabled}>
      <legend className={`mb-1 ${labelClass}`}>{t('form.plan.legend')}</legend>
      <div className="grid grid-cols-3 gap-2">
        {plans.map((p) => (
          <label key={p.code} className={`flex min-w-0 cursor-pointer flex-col gap-1 rounded-lg border p-2.5 text-sm has-[:checked]:border-aura-primary has-[:checked]:ring-1 has-[:checked]:ring-aura-primary has-[:focus-visible]:ring-2 ${value === p.code ? 'border-aura-primary' : 'border-aura-border'}`}>
            <span className="flex items-center gap-2 font-semibold text-aura-text">
              <input type="radio" name="plan" value={p.code} checked={value === p.code} onChange={() => onChange(p.code)} />
              {p.name}
            </span>
            <span className="text-xs text-aura-muted">{t('form.plan.trialDays', { days: p.trialDays })}</span>
            {prices[p.code] ? <span className="text-aura-text">{prices[p.code]}</span> : null}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
