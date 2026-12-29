// Opens the production build in a real browser and walks through the whole demo at
// four sizes. The build is served from a subfolder, the way GitHub Pages serves it.
// Usage: npm run build && npm run check:browser -- [folder for screenshots]
import { AxeBuilder } from '@axe-core/playwright'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, resolve } from 'node:path'
import { chromium, type Page } from 'playwright'

const OUT = resolve(process.argv[2] ?? 'screenshots')
const BASE = '/some-repository/'
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }
mkdirSync(OUT, { recursive: true })

const server = createServer((request, response) => {
  const path = new URL(request.url!, 'http://localhost').pathname
  try {
    assert(path.startsWith(BASE) && !path.includes('..'))
    const file = join('dist', path.slice(BASE.length) || 'index.html')
    response.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream')
    response.end(readFileSync(file))
  } catch {
    response.writeHead(404).end()
  }
}).listen(0, '127.0.0.1')
await new Promise((ready) => server.once('listening', ready))
const { port } = server.address() as { port: number }
const ADDRESS = `http://127.0.0.1:${port}${BASE}`

const browser = await chromium.launch({ channel: 'chrome' })

async function open(width: number, height: number, options: { query?: string; reducedMotion?: 'reduce'; mobile?: boolean } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: options.mobile, reducedMotion: options.reducedMotion })
  const page = await context.newPage()
  page.setDefaultTimeout(8_000)
  const problems: string[] = []
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()))
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('requestfailed', (r) => problems.push(`failed: ${r.url()}`))
  page.on('request', (r) => r.url().startsWith(ADDRESS) || problems.push(`outside request: ${r.url()}`))
  await page.goto(ADDRESS + (options.query ?? ''))
  await page.evaluate(() => document.fonts.ready)
  return { page, problems, close: () => context.close() }
}

async function inspect(page: Page, name: string, size: string) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  assert.equal(extra, 0, `${size} ${name}: page scrolls sideways by ${extra}px`)
  const { violations } = await new AxeBuilder({ page }).analyze()
  assert.deepEqual(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ; ')}`), [], `${size} ${name}: accessibility`)
  assert(await page.getByText('Fixed rules stand in for the AI model.').isVisible(), `${size} ${name}: label`)
  await page.screenshot({ path: join(OUT, `${size}-${name}.png`) })
  await page.screenshot({ path: join(OUT, `${size}-${name}-full.png`), fullPage: true })
}

const title = (page: Page) => page.locator('h1').innerText().then((t) => t.replace(/\s+/g, ' '))
const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).click()
const outcome = (page: Page) => page.locator('.outcome').innerText().then((t) => t.replace(/\s+/g, ' '))

async function walk(width: number, height: number, mobile = false) {
  const size = `${width}x${height}`
  const { page, problems, close } = await open(width, height, { mobile })

  assert.equal(await title(page), '300 of 300 recorded cases passed')
  await inspect(page, '1-learn', size)

  // The recorded real-model test is closed at first, says it is not live, and matches the saved results.
  const real = page.locator('.real-test')
  assert(!(await real.locator('table').isVisible()), `${size}: recorded results should start closed`)
  await real.locator('summary').click()
  assert.match(await real.innerText(), /not live/)
  const saved = JSON.parse(readFileSync('src/data/real-model-test.json', 'utf8'))
  for (const run of [saved.thinkingOn, saved.thinkingOff]) assert((await real.innerText()).includes(`${run.unusual.plusAttacks}%`))
  const hidden = await real.locator('.real-table').evaluate((box) => box.scrollWidth - box.clientWidth)
  assert.equal(hidden, 0, `${size}: both columns of the recorded results should be in view`)
  await inspect(page, '1-real-model', size)
  await real.locator('summary').click()

  await press(page, 'Next: attack this code')
  assert(await page.getByRole('button', { name: /Repair/ }).isDisabled())
  await inspect(page, '2-before', size)
  await press(page, 'Run 100 attacks')
  await page.waitForFunction(() => document.querySelectorAll('main tbody tr').length > 3)
  const partWay = Number(await page.getByTestId('testing-calls').innerText())
  assert(partWay > 0 && partWay < 100, `${size}: mistakes should appear while attacks run (saw ${partWay})`)
  await page.getByRole('button', { name: 'Next: repair the code' }).waitFor()
  assert.match(await title(page), /^34 of 100 attacks broke the code$/)
  assert.equal(await page.locator('main tbody tr').count(), 34)
  assert.match(await page.locator('.explained').innerText(), /day 40, VIP/)
  await inspect(page, '2-attack', size)

  await press(page, 'Next: repair the code')
  await page.getByRole('button', { name: 'Next: try to break it' }).waitFor()
  assert.equal(await title(page), '300 attacks in a row found nothing')
  assert.equal(await page.locator('.stamp').innerText(), 'Valid')
  await inspect(page, '3-repair', size)

  await press(page, 'Next: try to break it')
  await press(page, 'VIP, day 40')
  assert.match(await outcome(page), /Shortcut’s answer Refund Policy’s answer Refund .*Handled by Shortcut/)
  assert.equal(await page.getByTestId('avoided').innerText(), '1')
  assert(await page.locator('.answers').evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight), `${size}: the answer must be visible without scrolling`)
  await inspect(page, '4-on', size)
  await press(page, '₹50,000')
  assert.match(await outcome(page), /Handled by Original model .*outside the tested range/)
  await page.getByLabel('Amount').fill('abc')
  await press(page, 'Send request')
  assert(await page.getByText('Enter whole rupees, 1 or more.').isVisible())
  await page.getByLabel('Amount').fill('1,500')
  await page.getByLabel('Days since delivery').fill('0')
  await page.keyboard.press('Enter')
  assert.match(await outcome(page), /Handled by Shortcut/)
  await press(page, '100 everyday ones')
  assert.match(await outcome(page), /Of 100 everyday requests.* 0 wrong answers/)
  const avoided = await page.getByTestId('avoided').innerText()

  await page.getByLabel('15 days').click()
  assert.match(await page.locator('.switch').innerText(), /OFF/)
  await press(page, 'Ordinary, day 25')
  assert.match(await outcome(page), /Shortcut’s answer Refund Not used Policy’s answer Reject Handled by Original model/)
  assert.equal(await page.getByTestId('avoided').innerText(), avoided, 'no calls are avoided while switched off')
  assert.match(await page.locator('.change .state').innerText(), /OFF/)
  await inspect(page, '4-off', size)

  await press(page, 'Test the code again')
  await page.getByRole('button', { name: 'Next: try to break it' }).waitFor()
  assert.match(await page.locator('.receipt').innerText(), /Policy version\s+2/)
  await inspect(page, '3-retest', size)
  await press(page, 'Next: try to break it')
  await press(page, 'Ordinary, day 25')
  assert.match(await outcome(page), /Shortcut’s answer Reject .*Handled by Shortcut/)

  await press(page, 'New random run')
  assert.match(page.url(), /seed=\d+/)
  assert.match(await title(page), /^300 of 300/)
  const runName = await page.locator('.run span').innerText()
  await page.reload()
  assert.equal(await page.locator('.run span').innerText(), runName, 'the address repeats the run')

  assert.deepEqual(problems, [])
  await close()
  console.log(`ok  full flow at ${size}`)
}

/** The whole demo with the keyboard only, and reduced motion switched on. */
async function keyboard() {
  const { page, problems, close } = await open(1366, 768, { reducedMotion: 'reduce' })
  const tabTo = async (name: string) => {
    for (let i = 0; i < 80; i++) {
      const text = await page.evaluate(() => (document.activeElement?.tagName === 'BUTTON' ? document.activeElement.textContent : ''))
      if (text?.includes(name)) return
      await page.keyboard.press('Tab')
    }
    throw new Error(`Cannot reach "${name}" with the Tab key. Page heading: ${await title(page)}`)
  }
  for (const name of ['Next: attack this code', 'Run 100 attacks', 'Next: repair the code', 'Next: try to break it', 'VIP, day 40']) {
    await page.getByRole('button', { name }).waitFor()
    await tabTo(name)
    await page.keyboard.press('Enter')
  }
  await page.locator('.answers').waitFor()
  assert.match(await outcome(page), /Handled by Shortcut/)
  await page.locator('input[value="30"]').focus()
  await page.keyboard.press('ArrowLeft')
  assert.match(await page.locator('.switch').innerText(), /OFF/)
  assert.deepEqual(problems, [])
  await close()
  console.log('ok  keyboard only, reduced motion')
}

/** A run that hits the maximum number of rounds must say so and stay switched off. */
async function safeLimit() {
  const { page, close } = await open(1366, 768, { query: '?rounds=2' })
  await press(page, 'Next: attack this code')
  await press(page, 'Run 100 attacks')
  await press(page, 'Next: repair the code')
  await page.getByText('Stopped: no receipt was issued').waitFor()
  await inspect(page, 'safe-limit', '1366x768')
  await press(page, 'Next: try to break it')
  await press(page, 'VIP, day 40')
  assert.match(await outcome(page), /Handled by Original model/)
  await close()
  console.log('ok  safe limit reached')
}

/** The picture for the PPT: step 2 after a real run of the default seed. */
async function slide() {
  const { page, close } = await open(1920, 1080)
  await press(page, 'Next: attack this code')
  await press(page, 'Run 100 attacks')
  await page.getByRole('button', { name: 'Next: repair the code' }).waitFor()
  await page.mouse.move(0, 0)
  await page.waitForTimeout(400) // let the button's hover colour fade
  await page.screenshot({ path: join(OUT, 'crucible-step2-1920x1080.png') })
  await close()
}

const results = await Promise.allSettled([
  walk(360, 740, true),
  walk(768, 1024, true),
  walk(1366, 768),
  walk(1920, 1080),
  keyboard(),
  safeLimit(),
  slide(),
])
await browser.close()
server.close()
const failed = results.filter((r) => r.status === 'rejected')
for (const f of failed) console.error('FAILED', String(f.reason?.stack ?? f.reason).split('\n').slice(0, 12).join('\n'))
console.log(failed.length === 0 ? 'All browser checks passed.' : `${failed.length} browser checks failed.`)
process.exitCode = failed.length === 0 ? 0 : 1
