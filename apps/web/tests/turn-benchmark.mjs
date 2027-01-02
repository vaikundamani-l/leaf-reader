// Compare the same swipe path in isolated local React builds. No data is saved
// outside the disposable profiles. Timing is diagnostic, never a CI threshold.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import path from 'node:path'
import { chromium } from 'playwright-core'
import { readerServer } from './readerServer.mjs'

const builds = process.argv.slice(2)
if (!builds.length) builds.push('dist')
const rounds = Number(process.env.LEAF_ROUNDS || 1)
assert.ok(Number.isSafeInteger(rounds) && rounds > 0)
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome',
  args: ['--disable-dev-shm-usage'],
})

async function measure(build, round) {
  const root = path.resolve(build)
  const server = readerServer(() => root)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const context = await browser.newContext({viewport:{width:800,height:900}, hasTouch:true})
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', {
    type: 'touch' + type, touchPoints: x ? [{x,y:610}] : [],
  })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  async function swipe() {
    const before = await page.evaluate(() => {
      const doc = document.querySelector('#viewer iframe').contentDocument
      const options = { capture:true, once:true }
      window.sample = {}
      doc.addEventListener('touchmove', () => {
        const start = performance.now()
        requestAnimationFrame(() => requestAnimationFrame(() => {
          window.sample.preview = Math.round(performance.now() - start)
        }))
      }, options)
      doc.addEventListener('touchend', () => { window.sample.release = performance.now() }, options)
      return history.state.leafReader.cfi
    })
    await touch('Start', 735)
    for (const x of [650,604,560,520,435,380,340,305]) await touch('Move', x)
    await page.waitForFunction(() => window.sample.preview && document.querySelector('.paper-fold'))
    await touch('End')
    const result = await page.waitForFunction(cfi => {
      if (document.querySelector('#viewer canvas') || history.state.leafReader.cfi === cfi) return false
      return [window.sample.preview, Math.round(performance.now() - window.sample.release)]
    }, before)
    const values = await result.jsonValue()
    assert.ok(values.every(Number.isFinite))
    return values
  }
  try {
    await page.goto('http://127.0.0.1:' + server.address().port + '/leaf-reader/')
    await page.locator('[data-book-id="demo-sattam-arivom"] .open-tile').click()
    await page.waitForFunction(() => document.querySelector('#position').textContent.includes('/564'))
    for (const mode of ['Classic', 'RealBook']) {
      if (mode === 'RealBook') {
        await page.locator('#realbook-toggle').click()
        await page.locator('#reader.realbook').waitFor()
        await page.waitForTimeout(700)
      }
      await page.locator('#toc').evaluate(node => node.click())
      await page.locator('.chapter-item').nth(70).click()
      await page.waitForFunction(() => !document.querySelector('#dialog').open)
      await page.waitForTimeout(700)
      const samples = []
      for (let i = 0; i < 5; i++) {
        samples.push(await swipe())
        await page.waitForTimeout(150)
      }
      console.log(JSON.stringify({build, round, mode, samples}))
    }
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    server.closeAllConnections()
    server.close()
  }
}
try {
  for (let round = 1; round <= rounds; round++) {
    for (const build of builds) await measure(build, round)
  }
} finally {
  await browser.close()
}
