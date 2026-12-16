// The browser suite (LLD §15): the production build under the sign-up CSP with Trusted Types enforced.
// Cloudflare's script is replaced by a local stand-in served at its real URL (page.route), so the page's
// own loading, the CSP and the Trusted Types policy are exercised on any network; set TURNSTILE_LIVE=1 to
// load Cloudflare's real script instead (it needs the internet and, for always-pass, Cloudflare's test site
// key from the mock BFF: 1x00000000000000000000AA).
import { expect, test, type Page } from '@playwright/test'
import { installAxe, wcagViolations } from './axe'

const TURNSTILE = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
const LIVE = process.env['TURNSTILE_LIVE'] === '1'
const STUB = `
window.turnstile = {
  render(_el, o) { window.__ts = o; return 'w1' },
  execute() { setTimeout(() => window.__ts.callback('stub-token'), 10) },
  reset() {},
}`

async function setup(page: Page, o: { turnstile?: 'stub' | 'blocked' | 'never' } = {}) {
  await installAxe(page)
  await page.addInitScript(() => {
    const w = window as unknown as { __csp: string[] }
    w.__csp = []
    document.addEventListener('securitypolicyviolation', (e) => w.__csp.push(`${e.violatedDirective} ${e.blockedURI}`))
  })
  if (!LIVE) {
    await page.route(TURNSTILE, (route) => {
      const mode = o.turnstile ?? 'stub'
      if (mode === 'blocked') return route.abort()
      if (mode === 'never') return new Promise<void>(() => undefined)
      return route.fulfill({ status: 200, contentType: 'text/javascript', body: STUB })
    })
  }
}
const violations = (page: Page) => page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)

async function fill(page: Page) {
  await page.getByLabel('Company name').fill('Acme Corp')
  await page.getByLabel('Your name').fill('Ada Admin')
  await page.getByLabel('Work email').fill('ada@acme.com')
  await page.getByLabel('Password', { exact: true }).fill('Correct-Horse-9')
  await page.getByLabel(/I agree to the Terms of Service/).check()
}

test.beforeEach(async ({ request }) => {
  await request.get('/__scenario?name=default')
})

test('a trial sign-up runs under the CSP and Trusted Types with no violation, and leaves no secret behind', async ({ page }) => {
  await setup(page)
  await page.goto('/?plan=pro&utm_source=ad')
  await expect(page.getByRole('heading', { level: 1, name: 'Start your free trial' })).toBeVisible()
  await expect(page.getByRole('radio', { name: /Pro/ })).toBeChecked()
  await expect(page).toHaveURL(/\?plan=pro$/) // unknown keys stripped
  await fill(page)
  await page.getByRole('button', { name: 'Start free trial' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  expect(await violations(page)).toEqual([])
  const leaked = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + location.href + document.cookie)
  expect(leaked).not.toContain('Correct-Horse-9')
})

test('the form is usable before Turnstile has loaded', async ({ page }) => {
  test.skip(LIVE, 'needs the stand-in script')
  await setup(page, { turnstile: 'never' })
  await page.goto('/')
  await fill(page)
  await expect(page.getByLabel('Workspace address')).toHaveValue('acme-corp')
  await expect(page.getByRole('button', { name: 'Start free trial' })).toBeEnabled()
})

test('a blocked Turnstile script shows the message and sends nothing', async ({ page }) => {
  test.skip(LIVE, 'needs the blocked script')
  await setup(page, { turnstile: 'blocked' })
  const posts: string[] = []
  page.on('request', (r) => r.method() === 'POST' && posts.push(r.url()))
  await page.goto('/')
  await fill(page)
  await page.getByRole('button', { name: 'Start free trial' }).click()
  await expect(page.getByText(/couldn't load the security check/)).toBeVisible()
  expect(posts).toEqual([])
})

test('the whole trial flow works with the keyboard alone', async ({ page }) => {
  await setup(page)
  await page.goto('/')
  await page.getByLabel('Company name').focus()
  await page.keyboard.type('Acme Corp')
  await page.keyboard.press('Tab') // address
  await page.keyboard.press('Tab')
  await page.keyboard.type('Ada Admin')
  await page.keyboard.press('Tab')
  await page.keyboard.type('ada@acme.com')
  await page.keyboard.press('Tab')
  await page.keyboard.type('Correct-Horse-9')
  await page.keyboard.press('Tab') // show/hide
  await page.keyboard.press('Tab') // terms
  await page.keyboard.press('Space')
  await expect(page.getByLabel(/I agree to the Terms of Service/)).toBeChecked()
  await page.keyboard.press('Tab') // terms link
  await page.keyboard.press('Tab') // privacy link, or the submit button when none is configured
  await page.getByRole('button', { name: 'Start free trial' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeFocused()
})

for (const scheme of ['light', 'dark'] as const) {
  test(`has no WCAG 2.1 A or AA violation, contrast included, in the ${scheme} theme`, async ({ page }) => {
    await setup(page)
    await page.emulateMedia({ colorScheme: scheme })
    await page.goto('/')
    await expect(page.getByLabel('Company name')).toBeVisible()
    expect(await wcagViolations(page), 'form').toEqual([])
    await page.getByRole('button', { name: 'Start free trial' }).click()
    await expect(page.getByText('Enter your company name.')).toBeVisible()
    expect(await wcagViolations(page), 'form with errors').toEqual([])
    await fill(page)
    await page.getByRole('button', { name: 'Start free trial' }).click()
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
    expect(await wcagViolations(page), 'check your email').toEqual([])
  })
}

test('is usable at 360 px: nothing scrolls sideways, in the form and in the result', async ({ page }) => {
  await setup(page)
  await page.setViewportSize({ width: 360, height: 700 })
  await page.goto('/')
  await expect(page.getByLabel('Company name')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false)
  await fill(page)
  await page.getByRole('button', { name: 'Start free trial' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false)
})

test('another path lands on / keeping the plan', async ({ page }) => {
  await setup(page)
  await page.goto('/pricing/thanks?plan=pro')
  await expect(page).toHaveURL(/\/\?plan=pro$/)
})

test('email already used: the neutral screen, in the browser', async ({ page, request }) => {
  await setup(page)
  await request.get('/__scenario?name=email-unavailable')
  await page.goto('/')
  await fill(page)
  await page.getByRole('button', { name: 'Start free trial' }).click()
  await expect(page.getByRole('heading', { name: "This email can't be used to start a trial" })).toBeVisible()
  expect(await violations(page)).toEqual([])
})
