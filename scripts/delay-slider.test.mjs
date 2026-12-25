import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

const range = fs.readFileSync(new URL('../src/components/ui/QRange.vue', import.meta.url), 'utf8')
const swipe = fs.readFileSync(new URL('../src/directives/touch-swipe.js', import.meta.url), 'utf8')
const changelog = fs.readFileSync(new URL('../src/pages/ChangeLog.vue', import.meta.url), 'utf8')

test('range slider keeps a phone drag from being cancelled as a page pan', () => {
  assert.match(range, /touch-action:\s*none/)
  assert.match(range, /setPointerCapture/)
  assert.match(range, /pointercancel/)
  assert.match(range, /preventDefault/)
})

test('page swipe ignores a gesture that starts on the delay slider', () => {
  assert.match(swipe, /closest\('\.q-range'\)/)
})

test('2.5.2 changelog mentions the events refresh and the phone slider drag', () => {
  assert.match(changelog, /Version 2\.5\.2/)
  assert.match(changelog, /suggested start time updates the Dates list/)
  assert.match(changelog, /delay slider can be dragged/)
})
