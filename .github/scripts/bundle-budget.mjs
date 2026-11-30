#!/usr/bin/env node
// Fails the build when the shipped bundle outgrows its budget (gzip -9, as served compressed), as
// web-shell's does. Run after `npm run build`; `npm run budget` locally. Raise a limit on purpose, in the
// same pull request as the growth, with the reason in the CHANGELOG (LLD §14.1).
//
// One page: index.html and /assets/. A prospect's first paint matters, so the scripts the document loads
// first are budgeted on their own; the form must be interactive without Turnstile having loaded.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { gzipSync } from 'node:zlib'

const DIST = 'dist'
const KB = 1024
/** Limits about 20% over the first measured build on 2026-11-28 (entry 8.4 KB, total 271.4 KB, largest 67.2 KB, CSS 27.1 KB, images 36.4 KB; images rose to 77.9 KB on 2026-11-30 with the 42 KB brand logo the sign-in page uses, raised to 95 KB); the LLD's start values (§14.1) were 12 / 230 / 85 / 60 KB. */
export const BUDGET = {
  /** The scripts index.html loads before anything else (gzip). */
  entry: 10 * KB,
  /** Every JS and CSS file together (gzip). */
  total: 330 * KB,
  /** Any single JS or CSS file (gzip). */
  largest: 85 * KB,
  /** Every CSS file (gzip): Tailwind and all daisyUI themes (LLD §16 #16). */
  css: 33 * KB,
  /** Images on disk (already compressed formats). */
  images: 95 * KB,
}

const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]))
const gz = (f) => gzipSync(readFileSync(f), { level: 9 }).length
const kb = (n) => `${(n / KB).toFixed(1)} KB`

const all = walk(DIST)
const code = all.filter((f) => /\.(js|css)$/.test(f)).map((f) => ({ f, size: gz(f) }))
const html = readFileSync(join(DIST, 'index.html'), 'utf8')
const entryFiles = [...html.matchAll(/<script\b[^>]*\bsrc="(\/assets\/[^"]+\.js)"/g)].map((m) => join(DIST, m[1]))
const largest = code.reduce((a, b) => (b.size > a.size ? b : a), { f: '-', size: 0 })

const measured = {
  entry: entryFiles.reduce((a, f) => a + gz(f), 0),
  total: code.reduce((a, c) => a + c.size, 0),
  largest: largest.size,
  css: code.filter((c) => c.f.endsWith('.css')).reduce((a, c) => a + c.size, 0),
  images: all.filter((f) => /\.(jpe?g|png|webp|avif|gif|svg)$/.test(f)).reduce((a, f) => a + statSync(f).size, 0),
}

let failed = false
for (const key of Object.keys(BUDGET)) {
  const over = measured[key] > BUDGET[key]
  failed ||= over
  const note = key === 'largest' ? ` (${relative(DIST, largest.f)})` : ''
  console.log(`${over ? '✗' : '✓'} ${key.padEnd(10)} ${kb(measured[key]).padStart(10)} / ${kb(BUDGET[key])}${note}`)
  if (over) console.log(`::error title=Bundle budget::${key} is ${kb(measured[key])}, over its ${kb(BUDGET[key])} budget${note}`)
}
if (entryFiles.length === 0) {
  console.log('::error title=Bundle budget::index.html loads no /assets/ script; run npm run build first')
  failed = true
}
process.exit(failed ? 1 : 0)
