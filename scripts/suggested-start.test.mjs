import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { createServer } from 'vite'

const listing = fs.readFileSync(new URL('../src/pages/Listing.vue.js', import.meta.url), 'utf8')
const calc = fs.readFileSync(new URL('../src/scripts/badiCalc.js', import.meta.url), 'utf8')

test('Dates broadcasts a suggested-start change and both lists reload', () => {
  assert.match(listing, /\$emit\('suggestedStartChanged'/)
  assert.match(listing, /\$on\('suggestedStartChanged'/)
  assert.match(listing, /applySuggestedStart/)
  assert.match(listing, /reloadDates/)
  assert.match(calc, /cloneDeep\(prepareDateInfos\(year\)\)/)
})

test('switching suggested start times does not reuse mutated feast rows', async () => {
  const storeMap = new Map([
    ['coord.lat', '__q_numb|32.8193'],
    ['coord.lng', '__q_numb|34.9885'],
    ['coord.tz', '__q_numb|-120'],
    ['coord.name', '__q_strn|Haifa'],
    ['coord.source', '__q_strn|user']
  ])
  globalThis.window = globalThis
  globalThis.localStorage = {
    getItem: (k) => storeMap.has(k) ? storeMap.get(k) : null,
    setItem: (k, v) => { storeMap.set(k, String(v)) },
    removeItem: (k) => { storeMap.delete(k) }
  }
  globalThis.document = {
    getElementById: () => null,
    dispatchEvent: () => true,
    addEventListener: () => {},
    createElement: () => ({ style: {}, setAttribute: () => {} }),
    documentElement: { setAttribute() {} }
  }
  globalThis._messageBus = { $on() {}, $off() {}, $emit() {} }

  const server = await createServer({
    configFile: false,
    root: new URL('..', import.meta.url).pathname,
    server: { middlewareMode: true, watch: null, hmr: false },
    appType: 'custom',
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { extensions: ['.mjs', '.js', '.ts', '.jsx', '.tsx', '.json'] }
  })

  try {
    const badi = (await server.ssrLoadModule('/src/scripts/badiCalc.js')).default
    badi.reset()
    window.testTime = new Date('2026-12-25T12:00:00')
    badi.refreshDateInfo()

    const year = badi.di.bYear
    const evening = badi.buildSpecialDaysTable(year, '1930')
    const feast = evening.find((day) => day.Type === 'M' && !day.Time && day.EventTime)
    assert.ok(feast, 'expected a Feast that uses the suggested start time')
    assert.match(feast.EventTime, /7:30/)

    const earlier = badi.buildSpecialDaysTable(year, '1800')
    const earlierFeast = earlier.find((day) => day.D === feast.D)
    assert.match(earlierFeast.EventTime, /6:00/)
    assert.notEqual(earlier, evening)
    assert.notEqual(earlierFeast, feast)
    assert.match(feast.EventTime, /7:30/, 'the 7:30 pm table kept its own times')

    const eveningAgain = badi.buildSpecialDaysTable(year, '1930')
    const feastAgain = eveningAgain.find((day) => day.D === feast.D)
    assert.match(feastAgain.EventTime, /7:30/, 'returning to 7:30 pm restored that table')
  } finally {
    await server.close()
  }
})
