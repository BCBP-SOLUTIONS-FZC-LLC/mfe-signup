// axe-core in the page, limited to WCAG 2.1 A and AA (the constitution's accessibility standard).
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'

export const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

export type Violation = { id: string; impact: string | null; help: string; targets: string[] }

/** Installs axe before the page's own scripts run (call before `goto`). */
export const installAxe = (page: Page) => page.addInitScript({ content: axeSource })

/** The brand logotype is exempt from text contrast (WCAG 1.4.3), so `[data-logotype]` is left out of the run, as web-shell does. */
/** WCAG 2.1 A/AA violations on the page as it is now, one entry per rule with the failing nodes. */
export async function wcagViolations(page: Page): Promise<Violation[]> {
  // axe is installed by an init script (installAxe): this page's CSP and Trusted Types refuse addScriptTag.
  return page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (ctx: Document, o: unknown) => Promise<{ violations: { id: string; impact: string | null; help: string; nodes: { target: string[] }[] }[] }> } }).axe
    const result = await axe.run({ exclude: [['[data-logotype]']] } as unknown as Document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } })
    return result.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, targets: v.nodes.map((n) => n.target.join(' ')) }))
  })
}
