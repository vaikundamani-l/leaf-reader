import assert from 'node:assert/strict'
import samples from '../../../tests/support/formats.cjs'

// Keep a real IndexedDB on a disposable origin. Simulate its lifecycle events
// without deleting reader data or upgrading the schema.
async function trackStorage(page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'deviceMemory', {value: 4})
    const open = indexedDB.open.bind(indexedDB)
    const opened = []
    indexedDB.open = (...args) => {
      const request = open(...args)
      if (args[0] === 'leaf-reader') request.addEventListener('success', () => opened.push(request.result))
      return request
    }
    window.readerConnections = opened
  })
}

async function checkReconnect(page) {
  const result = await page.evaluate(async () => {
    const { get } = await import('./src/storage/database.js')
    const connections = window.readerConnections
    const before = await get('meta')
    const initial = connections.length
    const old = connections.at(-1)
    old.dispatchEvent(new Event('versionchange'))
    const [first, second] = await Promise.all([get('meta'), get('meta')])
    const replacement = connections.at(-1)
    replacement.close()
    replacement.dispatchEvent(new Event('close'))
    const last = await get('meta')
    return [connections.length - initial, [before,first,second,last].every(meta =>
      meta.books.some(book => book.title === 'Long document'))]
  })
  assert.deepEqual(result, [2, true])
}

export async function checkReliability(browser, url) {
  const context = await browser.newContext({viewport:{width:1200,height:900}, deviceScaleFactor:2})
  const page = await context.newPage()
  const errors = []
  page.setDefaultTimeout(20000)
  page.on('pageerror', error => errors.push(error.message))
  const at = selector => page.locator(selector)
  const button = name => page.getByRole('button', {name, exact:true})
  const canvas = at('.page-stage canvas')
  const input = page.getByLabel('Search PDF text')
  const matches = at('#dialog-body .stack button')
  const status = at('#dialog-body [role=status]')
  try {
    await trackStorage(page)
    await page.goto(url)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    await page.reload()
    await button('Import books').waitFor()
    const labels = Array.from({length:500}, (_,i) => i === 499 ? 'Garden end' : 'Garden ' + (i+1))
    await at('#files').setInputFiles({
      name:'Long document.pdf', mimeType:'application/pdf', buffer:Buffer.from(samples.samplePdf(labels)),
    })
    await button('Open Long document').waitFor()
    await checkReconnect(page)
    await button('Open Long document').click()
    await canvas.waitFor()
    const first = await canvas.elementHandle()
    await button('Zoom in').evaluate(node => {
      for (let i = 0; i < 12; i++) node.click()
    })
    await page.waitForFunction(old => !old.isConnected && old.width === 0, first)
    await page.waitForFunction(() => document.querySelector('.page-stage canvas')?.clientHeight > 2000)
    const pixels = await canvas.evaluate(node => node.width * node.height)
    assert.ok(pixels > 3900000 && pixels <= 4000000)
    await button('Fit page').click()
    await button('Search').click()
    await input.fill('Garden')
    await button('Find').click()
    await button('Next results').waitFor()
    assert.equal(await matches.count(), 50)
    await button('Next results').click()
    await status.filter({hasText:'page 101'}).waitFor()
    assert.match(await matches.first().innerText(), /^Page 51 ·/)
    await button('Previous results').click()
    await status.filter({hasText:'page 51'}).waitFor()
    assert.match(await matches.first().innerText(), /^Page 1 ·/)
    await input.fill('Missing text')
    await button('Find').click()
    await button('Stop search').click()
    await status.filter({hasText:'Search stopped'}).waitFor()
    await input.fill('Garden')
    await button('Find').click()
    await input.fill('Garden end')
    await button('Find').click()
    await status.filter({hasText:'Matching pages · 1'}).waitFor()
    assert.equal(await matches.count(), 1)
    await matches.first().click()
    await at('.page-stage canvas[aria-label="Page 500 of 500"]').waitFor()
    assert.equal(await matches.count(), 0)
    const last = await canvas.elementHandle()
    await at('#close-reader').click()
    await page.waitForFunction(old => !old.isConnected && old.width === 0, last)
    assert.deepEqual(errors, [])
    console.log('PASS offline IndexedDB recovery, 500-page PDF, search batches, stop, restart, page jump and bitmap release')
  } finally {
    await context.close()
  }
}
