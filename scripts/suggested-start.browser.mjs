// Changing Suggested start on Dates must refresh that list and the upcoming
// dates on Today without a reload. Run against `npm run preview`.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { chromium } from 'playwright-core'

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4173'
const outDir = process.env.ARTIFACT_DIR || '/opt/cursor/artifacts'
fs.mkdirSync(outDir, { recursive: true })

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage']
})
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
page.on('console', (msg) => {
  if (msg.type() !== 'error') return
  const text = msg.text()
  if (/_vercel\/insights|googleapis|gstatic|firebase|fonts\.g|Failed to load resource|net::ERR/i.test(text)) return
  errors.push(text)
})

// Keep upcoming Feasts on Today even when the real date falls in the Fast.
await page.clock.install({ time: new Date('2026-12-25T12:00:00') })

function suggestedTimes(selector) {
  return page.evaluate((sel) => {
    return [...document.querySelectorAll(sel)]
      .map((el) => el.innerText.replace(/\s+/g, ' ').trim())
      .filter((text) => text.startsWith('Suggested start at'))
  }, selector)
}

function flexibleTimes(times) {
  // Holy Days with a fixed clock, such as Naw-Rúz at sunset, keep that time.
  return times.filter((text) => /\b(?:6:00|6:30|7:00|7:30|8:00)\b/.test(text))
}

async function expectFlexible(selector, clock, label) {
  await page.waitForFunction(({ sel, want }) => {
    const times = [...document.querySelectorAll(sel)]
      .map((el) => el.innerText.replace(/\s+/g, ' ').trim())
      .filter((text) => text.startsWith('Suggested start at'))
      .filter((text) => /\b(?:6:00|6:30|7:00|7:30|8:00)\b/.test(text))
    return times.length > 0 && times.every((text) => text.includes(want))
  }, { sel: selector, want: clock })
  const times = flexibleTimes(await suggestedTimes(selector))
  assert.ok(times.length > 0, label + ' showed no suggested start times')
  assert.ok(times.every((text) => text.includes(clock)), label + ': ' + times.join(' | '))
}

await page.goto(base + '/#/', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.Home .dayList .SpecialTime')
await expectFlexible('.Home .dayList .SpecialTime', '7:30', 'Today starts at 7:30 pm')

await page.goto(base + '/#/listing', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('#Listing .suggestedStart select')
await expectFlexible('#Listing .dayList .SpecialTime', '7:30', 'Dates starts at 7:30 pm')

await page.locator('#Listing .suggestedStart select').selectOption('1800')
await expectFlexible('#Listing .dayList .SpecialTime', '6:00', 'Dates did not refresh to 6:00 pm')

await page.goto(base + '/#/', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.Home .dayList')
await expectFlexible('.Home .dayList .SpecialTime', '6:00', 'Today did not refresh to 6:00 pm')
assert.ok(await page.locator('.Home .dayList .links').count() > 0, 'Today collapsed the first upcoming date links after the start time changed')
await page.screenshot({ path: outDir + '/suggested-start-today.png' })

await page.goto(base + '/#/listing', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('#Listing .suggestedStart select')
await page.locator('#Listing .suggestedStart select').selectOption('1930')
await expectFlexible('#Listing .dayList .SpecialTime', '7:30', 'Dates did not restore 7:30 pm')

await page.goto(base + '/#/', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.Home .dayList')
await expectFlexible('.Home .dayList .SpecialTime', '7:30', 'Today did not restore 7:30 pm')

await page.goto(base + '/#/listing', { waitUntil: 'domcontentloaded' })
await page.locator('#Listing .suggestedStart select').selectOption('')
await page.waitForFunction(() => {
  return [...document.querySelectorAll('#Listing .dayList .SpecialTime')]
    .every((el) => !el.innerText.includes('Suggested start at'))
})
await page.goto(base + '/#/', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.Home .dayList')
const homeNone = await suggestedTimes('.Home .dayList .SpecialTime')
assert.equal(homeNone.length, 0, 'Today still showed suggested start times after none: ' + homeNone.join(' | '))

assert.deepEqual(errors, [], 'console errors: ' + errors.join('\n'))
await browser.close()
console.log('suggested start refresh checks passed')
