import type { FieldName } from '../../../domain/entities/types'

type T = (key: string, vars?: Record<string, string | number>) => string

const FIELD_NOUN: Partial<Record<FieldName, string>> = {
  companyName: 'form.field.company',
  slug: 'form.field.slug',
  adminName: 'form.field.name',
  adminEmail: 'form.field.email',
  password: 'form.field.password',
  seats: 'form.field.seats',
}

const BY_CODE: Record<string, string> = {
  'companyName:too-short': 'form.err.company.tooShort',
  'companyName:too-long': 'form.err.company.tooLong',
  'slug:too-short': 'form.err.slug.tooShort',
  'slug:too-long': 'form.err.slug.tooLong',
  'slug:pattern': 'form.err.slug.pattern',
  'slug:double-hyphen': 'form.err.slug.doubleHyphen',
  'slug:reserved': 'form.err.slug.reserved',
  'adminName:too-long': 'form.err.name.tooLong',
  'adminEmail:too-long': 'form.err.email.tooLong',
  'adminEmail:invalid': 'form.err.email.invalid',
  'password:too-short': 'form.err.password.tooShort',
  'password:too-long': 'form.err.password.tooLong',
  'password:too-few-classes': 'form.err.password.tooFewClasses',
  'password:is-email': 'form.err.password.isEmail',
  'acceptTerms:must-accept': 'form.err.terms',
  'seats:not-integer': 'form.err.seats.notInteger',
  'seats:too-few': 'form.err.seats.tooFew',
  'seats:too-many': 'form.err.seats.tooMany',
  'plan:unknown-plan': 'form.err.plan',
  'payment:payment-incomplete': 'form.err.payment',
}

/** The sentence for a field rule's failure code (never the wire code itself). */
export function fieldMessage(t: T, field: FieldName, code: string): string {
  if (code === 'server') return t('form.err.server')
  const key = BY_CODE[`${field}:${code}`]
  if (key) return t(key)
  if (code === 'control-chars') return t('form.err.invalidChars', { field: t(FIELD_NOUN[field] ?? 'form.field.name') })
  const noun = FIELD_NOUN[field]
  return noun ? t('form.err.required', { field: t(noun) }) : t('form.err.server')
}
