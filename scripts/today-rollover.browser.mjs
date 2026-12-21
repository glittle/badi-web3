// Today must keep the Day / Month / Year / Unity strips, banner, sun-chart
// weekday, and verse heading in sync when the open app crosses sunset,
// midnight, or several Badíʿ days. Run against `npm run preview`.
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

const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1
})

const errors = []
page.on('pageerror', (err) => errors.push(err.message))
page.on('console', (msg) => {
  if (msg.type() !== 'error') return
  const text = msg.text()
  if (/_vercel\/insights|googleapis|gstatic|firebase|fonts\.g|Failed to load resource|net::ERR/i.test(text)) return
  errors.push(text)
})

// The app records pulse and resume timestamps from Date.now() on load.
// Install a progressing clock before that, seeded before the fixtures, so a
// later fixed-time jump cannot move those timestamps into the future and
// make the 250ms pulse throttle or the one-minute resume throttle drop updates.
await page.clock.install({ time: new Date('2026-12-17T12:00:00') })

await page.goto(base + '/#/', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.Home .Grid19')
await page.waitForSelector('.topDate')

async function pulseAt(iso) {
  await page.evaluate((when) => {
    window.doPulse(new Date(when))
  }, iso)
  // doPulse ignores a second call inside 250ms, and Grid19 paints on a timeout.
  await page.waitForTimeout(350)
  await page.waitForFunction(() => window._nowDi && window._nowDi.stamp)
}

async function readToday() {
  return page.evaluate(() => {
    const grids = [...document.querySelectorAll('.Home .Grid19')].map((grid) => ({
      desc: ((grid.querySelector('.desc') || {}).innerText || '').trim(),
      mid: ((grid.querySelector('.type') || {}).innerText || '').trim(),
      now: ((grid.querySelector('.cell.now .a') || {}).innerText || '').trim()
    }))
    const di = window._nowDi || {}
    return {
      top: ((document.querySelector('.topDate') || {}).innerText || '').replace(/\s+/g, ' ').trim(),
      verse: ((document.querySelector('.verse .heading .desc') || {}).innerText || '').replace(/\s+/g, ' ').trim(),
      weekday: ((document.querySelector('.highcharts-title') || {}).innerText || '').replace(/\s+/g, ' ').trim(),
      listing: ((document.querySelector('.Home .dayList') || {}).innerText || '').replace(/\s+/g, ' ').trim(),
      grids,
      di: {
        bDay: di.bDay,
        bMonth: di.bMonth,
        bYear: di.bYear,
        bYearInVahid: di.bYearInVahid,
        bVahid: di.bVahid,
        eve: !!(di.bNow && di.bNow.eve),
        weekday: di.bWeekday,
        dayNamePri: di.bDayNamePri,
        dayNameSec: di.bDayNameSec,
        monthNamePri: di.bMonthNamePri,
        monthNameSec: di.bMonthNameSec,
        yearNamePri: di.bYearInVahidNamePri,
        yearNameSec: di.bYearInVahidNameSec,
        weekdayNamePri: di.bWeekdayNamePri,
        weekdayNameSec: di.bWeekdayNameSec,
        stamp: di.stamp
      }
    }
  })
}

function plain(html) {
  return String(html || '').replace(/<[^>]+>/g, '')
}

function assertTodayInSync(state, label) {
  const { di, grids, top, verse, weekday } = state
  assert.equal(grids.length, 4, label + ': expected four date strips')

  assert.equal(grids[0].desc, 'Day ' + di.bDay, label + ': Day strip title')
  assert.equal(grids[0].mid, plain(di.dayNamePri + ' (' + di.dayNameSec + ')'), label + ': Day strip name')
  assert.equal(grids[0].now, String(di.bDay), label + ': Day strip highlight')

  if (di.bMonth) {
    assert.equal(grids[1].desc, 'Month ' + di.bMonth, label + ': Month strip title')
    assert.equal(grids[1].mid, plain(di.monthNamePri + ' (' + di.monthNameSec + ')'), label + ': Month strip name')
    assert.equal(grids[1].now, String(di.bMonth), label + ': Month strip highlight')
  }

  assert.equal(grids[2].desc, 'Year ' + di.bYearInVahid + ' (' + di.bYear + ' BE)', label + ': Year strip title')
  assert.equal(grids[2].now, String(di.bYearInVahid), label + ': Year strip highlight')

  assert.equal(grids[3].desc, 'Unity ' + di.bVahid, label + ': Unity strip title')
  assert.equal(grids[3].now, String(di.bVahid), label + ': Unity strip highlight')

  assert.match(top, new RegExp('\\b' + di.bDay + '\\b'), label + ': banner day')
  assert.match(top, new RegExp(plain(di.monthNamePri).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), label + ': banner month')
  assert.match(weekday, new RegExp('Weekday ' + di.weekday), label + ': sun chart weekday')
  assert.match(verse, di.eve ? /^Evening Verse/ : /^Daytime Verse/, label + ': verse heading')
}

const steps = [
  { iso: '2026-12-18T12:00:00', label: '18 Dec noon (Questions 7)' },
  { iso: '2026-12-19T12:00:00', label: '19 Dec noon (Questions 8)' },
  { iso: '2026-12-20T12:00:00', label: '20 Dec noon (Questions 9)' },
  { iso: '2026-12-20T20:00:00', label: '20 Dec evening after sunset (Questions 10)' },
  { iso: '2026-12-21T00:30:00', label: '21 Dec after midnight, still Questions 10' },
  { iso: '2026-12-21T12:00:00', label: '21 Dec noon (Questions 10)' },
  { iso: '2026-12-31T12:00:00', label: '31 Dec noon (month rollover into Power)' },
  { iso: '2027-03-22T12:00:00', label: '22 Mar 2027 noon (year rollover)' }
]

let previousDay = null
let previousMonth = null
let previousYear = null
let sawEvening = false
let sawDaytimeAfterMidnight = false
let sawMonthChange = false
let sawYearChange = false

for (const step of steps) {
  await pulseAt(step.iso)
  const state = await readToday()
  assertTodayInSync(state, step.label)
  if (previousDay != null && state.di.bDay !== previousDay) {
    assert.notEqual(state.grids[0].now, String(previousDay), step.label + ': Day strip stayed on the previous day')
  }
  if (state.di.eve) sawEvening = true
  if (step.iso.startsWith('2026-12-21T00:30') && !state.di.eve) sawDaytimeAfterMidnight = true
  if (previousMonth != null && state.di.bMonth !== previousMonth) sawMonthChange = true
  if (previousYear != null && state.di.bYear !== previousYear) sawYearChange = true
  previousDay = state.di.bDay
  previousMonth = state.di.bMonth
  previousYear = state.di.bYear
}

assert.equal(sawEvening, true, 'expected an evening Badíʿ day after sunset')
assert.equal(sawDaytimeAfterMidnight, true, 'expected the daytime half of the same Badíʿ day after midnight')
assert.equal(sawMonthChange, true, 'expected the Month strip to cross a month boundary')
assert.equal(sawYearChange, true, 'expected the Year strip to cross Naw-Rúz')

await page.screenshot({ path: outDir + '/today-rollover.png' })

// Dates and Verse stay mounted under keep-alive. After a day change they
// should show the new current day as well.
await pulseAt('2026-12-18T12:00:00')
const beforeNav = await readToday()
await page.goto(base + '/#/listing', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('#Listing .dayContent.Today')

async function listingTodayLine() {
  return page.evaluate(() => {
    const el = document.querySelector('#Listing .dayContent.Today .Today2')
    return el ? el.innerText.replace(/\s+/g, ' ').trim() : ''
  })
}

const listingBefore = await listingTodayLine()
assert.match(listingBefore, /\b7\b/, 'Dates page opened on the wrong day: ' + listingBefore)

// doPulse(date) clears the year-table caches. Advance the clock and pulse
// with no test date so the already-built Dates table has to refresh in place.
await page.clock.setFixedTime(new Date('2026-12-21T12:00:00'))
await page.evaluate(() => {
  window.doPulse()
})
await page.waitForTimeout(350)
const listingToday = await listingTodayLine()
const listingDi = await page.evaluate(() => ({
  day: window._nowDi.bDay,
  month: window._nowDi.bMonthNamePri,
  testTime: window.testTime || null
}))
assert.equal(listingDi.testTime, null, 'cache-preserving pulse left a test clock in place')
assert.match(listingToday, new RegExp('\\b' + listingDi.day + '\\b'), 'Dates page Today line missed the new day: ' + listingToday)
assert.match(listingToday, new RegExp(plain(listingDi.month).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'Dates page Today line missed the new month')
assert.doesNotMatch(listingToday, /\b7\b/, 'Dates page Today line stayed on the previous day')

await page.goto(base + '/#/verse', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('article.Verse')
// Same frozen instant would make doPulse() look like a rapid repeat and skip.
await page.clock.setFixedTime(new Date('2026-12-21T12:00:01'))
await page.evaluate(() => {
  window.doPulse()
})
await page.waitForTimeout(350)
const verseDay = await page.locator('article.Verse .source').innerText()
assert.match(verseDay, /morning of December 21/, 'Verse page did not show the daytime date')
await page.clock.setFixedTime(new Date('2026-12-22T20:00:00'))
await page.evaluate(() => {
  window.doPulse()
})
await page.waitForTimeout(350)
const verseEve = await page.locator('article.Verse .source').innerText()
assert.match(verseEve, /evening of December 22/, 'Verse page stayed on the previous day')

await page.goto(base + '/#/', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.Home .Grid19')
await page.waitForTimeout(350)
const backHome = await readToday()
assertTodayInSync(backHome, 'back on Today after visiting other pages')
assert.notEqual(backHome.di.stamp, beforeNav.di.stamp)

// Sleep/resume: move the clock forward without firing the minute timer, then
// let focus and the Page Lifecycle resume event refresh Today on their own.
async function resumeTo(iso, eventName, label) {
  const before = await readToday()
  await page.clock.setFixedTime(new Date(iso))
  await page.evaluate((name) => {
    if (name === 'focus') window.dispatchEvent(new Event('focus'))
    else document.dispatchEvent(new Event('resume'))
  }, eventName)
  await page.waitForTimeout(350)
  const after = await readToday()
  assertTodayInSync(after, label)
  assert.notEqual(after.di.stamp, before.di.stamp, label + ': date did not change')
  assert.equal(await page.evaluate(() => window.testTime || null), null, label + ': resume used a test clock')
}

await resumeTo('2026-12-23T12:00:00', 'focus', 'after focus resume')
await resumeTo('2026-12-24T19:45:00', 'resume', 'after lifecycle resume')

assert.deepEqual(errors, [], 'console errors: ' + errors.join('\n'))
await browser.close()
console.log('today rollover checks passed')
