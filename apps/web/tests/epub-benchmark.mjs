// Run only against local static builds. Each book gets a clean origin and profile.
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

async function measure(build, id, round) {
  const root = path.resolve(build)
  const server = readerServer(() => root)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const context = await browser.newContext({ viewport: { width: 800, height: 900 } })
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  // Heap statistics exclude Blob storage. Track only URL strings and sizes,
  // without retaining the files or their backing buffers in the benchmark.
  await page.addInitScript(() => {
    const urls = new Map()
    const { createObjectURL, revokeObjectURL } = URL
    URL.createObjectURL = blob => {
      const url = createObjectURL.call(URL, blob)
      urls.set(url, blob.size)
      return url
    }
    URL.revokeObjectURL = url => {
      urls.delete(url)
      return revokeObjectURL.call(URL, url)
    }
    window.blobStats = () => ({
      urls: urls.size,
      blobMiB: Math.round([...urls.values()].reduce((a,b) => a+b, 0) / 1048576 * 10) / 10,
    })
  })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const tile = page.locator('article[data-book-id="' + id + '"]')
  const open = tile.locator('.book-open, .open-tile')
  const elapsed = start => page.evaluate(start => Math.round(performance.now() - start), start)
  const startAction = node => {
    const start = performance.now()
    node.click()
    return start
  }
  async function read() {
    await open.waitFor()
    const start = await open.evaluate(startAction)
    await page.waitForFunction(() => document.querySelector('#reader-loading').hidden &&
      document.querySelector('#viewer iframe')?.contentDocument?.body && history.state?.leafReader?.cfi)
    const visible = await elapsed(start)
    await page.waitForFunction(() => /p\. \d+\/\d+/.test(document.querySelector('#position').textContent))
    const indexed = await elapsed(start)
    const pages = await page.locator('#position').evaluate(node => Number(node.textContent.match(/p\. \d+\/(\d+)/)[1]))
    return { visible, indexed, pages }
  }
  async function close() {
    await page.locator('#close-reader').evaluate(startAction)
    await page.locator('#reader').waitFor({state:'hidden'})
    await open.waitFor()
    assert.equal(await page.locator('#viewer iframe').count(), 0)
  }
  async function memory() {
    await cdp.send('HeapProfiler.collectGarbage')
    const {usedSize, backingStorageSize} = await cdp.send('Runtime.getHeapUsage')
    const mib = bytes => Math.round(bytes / 1048576 * 10) / 10
    return { jsMiB:mib(usedSize), buffersMiB:mib(backingStorageSize), ...await page.evaluate(() => window.blobStats()) }
  }
  try {
    await page.goto('http://127.0.0.1:' + server.address().port + '/leaf-reader/')
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    const first = await read()
    const inReader = await memory()
    await close()
    const repeat = []
    for (let i = 0; i < 2; i++) {
      const result = await read()
      assert.equal(result.pages, first.pages)
      repeat.push(result.visible)
      await close()
    }
    const closed = await memory()
    await tile.locator('.book-meta button, .tile-actions button').last().click()
    await page.getByRole('button', {name:'Save offline', exact:true}).click()
    await page.waitForFunction(() => !document.querySelector('#dialog').open && !history.state.leafReader.dialog)
    await context.setOffline(true)
    await page.reload()
    const offline = await read()
    assert.equal(offline.pages, first.pages)
    const previous = await page.evaluate(() => history.state.leafReader.cfi)
    const nextStart = await page.locator('#next').evaluate(startAction)
    await page.waitForFunction(last => history.state.leafReader.cfi !== last, previous)
    const next = await elapsed(nextStart)
    const resizeStart = await page.evaluate(() => performance.now())
    await page.setViewportSize({width:390,height:844})
    await page.waitForFunction(() => {
      const frame = document.querySelector('#viewer iframe')
      if (!frame?.contentDocument?.body) return false
      const columns = parseFloat(frame.contentWindow.getComputedStyle(frame.contentDocument.body).columnWidth)
      return columns > 0 && columns <= 390 && frame.contentDocument.fonts.status === 'loaded'
    })
    const reflow = await elapsed(resizeStart)
    assert.deepEqual(errors, [])
    console.log(JSON.stringify({ build, id, round, first, repeat, offline:offline.visible, next, reflow, inReader, closed }))
  } catch (error) {
    console.error(build, id, errors, await page.locator('#position').textContent(),
      await page.evaluate(() => {
        const frame = document.querySelector('#viewer iframe')
        return frame?.contentDocument?.body && [frame.clientWidth,frame.contentWindow.getComputedStyle(frame.contentDocument.body).columnWidth]
      }))
    throw error
  } finally {
    await context.close()
    server.closeAllConnections()
    server.close()
  }
}

try {
  console.error('Chromium', browser.version(), '· timings in ms, post-GC heap and backing storage in MiB')
  for (let round = 1; round <= rounds; round++) {
    for (const id of ['demo-gita-children','demo-sattam-arivom']) {
      for (const build of builds) await measure(build, id, round)
    }
  }
} finally {
  await browser.close()
}
