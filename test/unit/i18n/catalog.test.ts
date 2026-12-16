// Every key used exists, no key is unused, and presentation holds no hard-coded user-facing text (LLD §9.1).
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from '@rstest/core'
import chrome from '../../../src/infrastructure/configuration/locales/en.json'
import done from '../../../src/infrastructure/configuration/locales/en/done.json'
import form from '../../../src/infrastructure/configuration/locales/en/form.json'
import outcomes from '../../../src/infrastructure/configuration/locales/en/outcomes.json'
import progress from '../../../src/infrastructure/configuration/locales/en/progress.json'
import slug from '../../../src/infrastructure/configuration/locales/en/slug.json'

const catalogue: Record<string, string> = { ...chrome, ...form, ...progress, ...slug, ...done, ...outcomes }
const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]))
const files = walk('src').filter((f) => /\.(ts|tsx)$/.test(f))
const source = files.map((f) => readFileSync(f, 'utf8')).join('\n')

const KEY = /['"`]((?:app|common|layout|page|errors|form|progress|slug|done|outcomes)\.[A-Za-z0-9.]+)['"`]/g
/** Keys built at run time (a template with one variable), listed so they count as used. */
const DYNAMIC = ['form.mode.trial', 'form.mode.paid', 'outcomes.wait.session', 'outcomes.wait.email']

describe('message catalogue', () => {
  const used = new Set([...source.matchAll(KEY)].map((m) => m[1]!).concat(DYNAMIC))
  it('every key used in the source exists', () => {
    expect([...used].filter((k) => !(k in catalogue) && !k.endsWith('.')).sort()).toEqual([])
  })
  it('no key is unused', () => {
    expect(Object.keys(catalogue).filter((k) => !used.has(k)).sort()).toEqual([])
  })
  it('no two files define the same key', () => {
    const all = [chrome, form, progress, slug, done, outcomes].flatMap((c) => Object.keys(c))
    expect(all.length).toBe(new Set(all).size)
  })
  it('every message is non-empty', () => {
    expect(Object.entries(catalogue).filter(([, v]) => v.trim() === '')).toEqual([])
  })
  it('presentation has no hard-coded user-facing text', () => {
    const offenders = files
      .filter((f) => f.startsWith(join('src', 'presentation')) && f.endsWith('.tsx'))
      .flatMap((f) => readFileSync(f, 'utf8').split('\n').flatMap((line, i) => (/>\s*[A-Za-z][^<>{}]*[A-Za-z]\s*<\/?/.test(line) && !/^\s*(\/\/|\*|import)/.test(line) ? [`${f}:${i + 1}: ${line.trim()}`] : [])))
    expect(offenders).toEqual([])
  })
})
