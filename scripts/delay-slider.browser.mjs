// Phone drag on the Today delay slider must follow the finger, update the
// shown seconds, and leave page swipe / scroll alone. Run against `npm run preview`.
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
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true
})
const page = await context.newPage()
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
page.on('console', (msg) => {
  if (msg.type() !== 'error') return
  const text = msg.text()
  if (/_vercel\/insights|googleapis|gstatic|firebase|fonts\.g|Failed to load resource|net::ERR/i.test(text)) return
  errors.push(text)
})

await page.goto(base + '/#/', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.tapDelayArea .q-range')
await page.locator('.tapDelayArea .q-range').scrollIntoViewIfNeeded()

function sliderState() {
  return page.evaluate(() => {
    const slider = document.querySelector('.tapDelayArea .q-range')
    const label = document.querySelector('.tapDelayArea span span')
    return {
      value: Number(slider && slider.getAttribute('aria-valuenow')),
      label: label ? label.innerText.trim() : '',
      touchAction: slider ? getComputedStyle(slider).touchAction : '',
      hash: location.hash,
      scrollTop: document.querySelector('.layout-view')?.scrollTop || 0
    }
  })
}

async function touchDrag(fromRatio, toRatio) {
  const box = await page.locator('.tapDelayArea .q-range').boundingBox()
  assert.ok(box, 'delay slider has no box')
  const y = box.y + box.height / 2
  const startX = box.x + box.width * fromRatio
  const endX = box.x + box.width * toRatio
  const client = await context.newCDPSession(page)
  const send = (type, x) => client.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: type === 'touchEnd' ? [] : [{ x, y }]
  })
  await send('touchStart', startX)
  const steps = 10
  for (let i = 1; i <= steps; i++) {
    await send('touchMove', startX + (endX - startX) * (i / steps))
  }
  await send('touchEnd', endX)
  await client.detach()
}

const before = await sliderState()
assert.equal(before.touchAction, 'none', 'slider must opt out of browser pan')

const box = await page.locator('.tapDelayArea .q-range').boundingBox()
await page.touchscreen.tap(box.x + box.width * 0.25, box.y + box.height / 2)
await page.waitForFunction(() => {
  const slider = document.querySelector('.tapDelayArea .q-range')
  return slider && slider.getAttribute('aria-valuenow') !== '2000'
})
const afterTap = await sliderState()
assert.ok(afterTap.value > 0, 'tap did not set the delay')
assert.equal(afterTap.label, (Math.round(afterTap.value / 100) / 10).toFixed(1) + ' s')

const scrollBeforeDrag = (await sliderState()).scrollTop
await touchDrag(0.15, 0.9)
await page.waitForFunction((prev) => {
  const slider = document.querySelector('.tapDelayArea .q-range')
  return slider && Number(slider.getAttribute('aria-valuenow')) > prev
}, afterTap.value)
const afterDrag = await sliderState()
assert.ok(afterDrag.value >= 12000, 'touch drag did not follow the finger: ' + afterDrag.value)
assert.equal(afterDrag.label, (Math.round(afterDrag.value / 100) / 10).toFixed(1) + ' s')
assert.equal(afterDrag.hash, '#/', 'slider drag changed the page')
assert.equal(afterDrag.scrollTop, scrollBeforeDrag, 'slider drag scrolled the page')

await page.mouse.move(box.x + box.width * 0.9, box.y + box.height / 2)
await page.mouse.down()
await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2, { steps: 8 })
await page.mouse.up()
await page.waitForFunction((prev) => {
  const slider = document.querySelector('.tapDelayArea .q-range')
  return slider && Number(slider.getAttribute('aria-valuenow')) < prev
}, afterDrag.value)
const afterMouse = await sliderState()
assert.ok(afterMouse.value <= 4000, 'mouse drag did not move the slider: ' + afterMouse.value)
assert.equal(afterMouse.label, (Math.round(afterMouse.value / 100) / 10).toFixed(1) + ' s')

// A wide horizontal swipe that starts off the slider still changes pages.
const view = await page.locator('.layout-view').boundingBox()
const swipeY = view.y + 24
const swipeClient = await context.newCDPSession(page)
await swipeClient.send('Input.dispatchTouchEvent', {
  type: 'touchStart',
  touchPoints: [{ x: view.x + view.width * 0.85, y: swipeY }]
})
for (let i = 1; i <= 8; i++) {
  await swipeClient.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: view.x + view.width * (0.85 - 0.7 * (i / 8)), y: swipeY }]
  })
}
await swipeClient.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
await swipeClient.detach()
await page.waitForFunction(() => location.hash !== '#/' && location.hash !== '#')
assert.notEqual((await sliderState()).hash, '#/', 'horizontal swipe no longer changes pages')

await page.screenshot({ path: outDir + '/delay-slider-phone.png' })
assert.deepEqual(errors, [])
await browser.close()
console.log('delay slider phone drag ok')
