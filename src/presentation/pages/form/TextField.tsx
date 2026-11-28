import { Field } from '../../components/Field'
import { input } from '../../components/styles'

export interface TextFieldProps {
  id: string
  label: string
  value: string
  onChange(v: string): void
  onBlur(): void
  error?: string
  helper?: string
  type?: 'text' | 'email'
  autoComplete?: string
  inputMode?: 'email' | 'text'
  disabled?: boolean
  prefix?: string
  maxLength?: number
}

/** Company, name, email and the address share one control. */
export function TextField({ id, label, value, onChange, onBlur, error, helper, type = 'text', autoComplete, inputMode, disabled, prefix, maxLength }: TextFieldProps) {
  return (
    <Field id={id} label={label} helper={helper} error={error}>
      {({ describedBy, invalid }) => (
        <div className="flex items-center gap-1">
          {prefix ? <span className="shrink-0 text-sm text-aura-muted">{prefix}</span> : null}
          <input
            id={id}
            className={input}
            type={type}
            value={value}
            autoComplete={autoComplete}
            inputMode={inputMode}
            disabled={disabled}
            maxLength={maxLength}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
          />
        </div>
      )}
    </Field>
  )
}
