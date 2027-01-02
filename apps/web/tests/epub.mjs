import assert from 'node:assert/strict'

export async function trackAssets(page) {
  // Heap statistics exclude Blob storage. Track only URL strings and sizes,
  // without retaining the files or their backing buffers in the benchmark.
  await page.addInitScript(() => {
    if (window !== window.top) return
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
}

// Exercise a real image on demand, then reopen it privately with no network.
export async function checkIllustrations(browser, url) {
  const context = await browser.newContext({viewport:{width:1200,height:850}, hasTouch:true})
  const page = await context.newPage()
  const errors = []
  page.setDefaultTimeout(20000)
  page.on('pageerror', error => errors.push(error.message))
  const tile = page.locator('article[data-book-id="demo-gita-children"]')
  const options = () => tile.locator('.tile-actions button').last().click()
  const click = name => page.getByRole('button', {name, exact:true}).click()
  const closed = () => page.waitForFunction(() => !document.querySelector('#dialog').open && !history.state.leafReader.dialog)
  const stats = () => page.evaluate(() => window.blobStats())
  const chapter = () => page.waitForFunction(() => {
    const frame = document.querySelector('#viewer iframe')
    const doc = frame?.contentDocument
    return doc?.querySelector('figure img')?.naturalWidth && doc.querySelector('.verseindex') &&
      doc.fonts.status === 'loaded' && getComputedStyle(frame).contentVisibility !== 'hidden' &&
      document.querySelector('#position').textContent.includes('வருந்துகிறான்')
  })
  async function exit() {
    await page.locator('#close-reader').click()
    await page.locator('#reader').waitFor({state:'hidden'})
    await page.waitForFunction(() => window.blobStats().urls === 0)
  }
  try {
    await trackAssets(page)
    await page.goto(url)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await options()
    await click('Save offline')
    await closed()
    await context.setOffline(true)
    await page.reload()
    await tile.locator('.open-tile').click()
    await page.waitForFunction(() => document.querySelector('#position').textContent.includes('/495'))
    const cover = await stats()
    assert.ok(cover.blobMiB > 0 && cover.blobMiB < 4)
    await page.locator('#toc').click()
    await page.locator('.chapter-item').filter({hasText:'அர்ஜுனன் ஏன் வருந்துகிறான்?'}).first().click()
    await chapter()
    assert.ok((await stats()).urls > cover.urls)
    await page.locator('#bookmark').click()
    await page.locator('#bookmark.marked').waitFor()
    await exit()
    await options()
    await click('Move to Private Library')
    const password = page.locator('#dialog input[type=password]')
    for (const i of [0,1]) await password.nth(i).fill('temporary-test-only')
    await click('Move to Private Library')
    await closed()
    await click('Private Library')
    await password.first().fill('temporary-test-only')
    await click('Unlock')
    await page.locator('.private-row button').first().click()
    await chapter()
    await page.locator('#bookmark.marked').waitFor()
    await checkPrivateTurn(page)
    await exit()
    assert.equal(await tile.count(), 0)
    assert.ok(await page.evaluate(async () => {
      const {get} = await import('./src/storage/database.js')
      return !await get('offline:demo-gita-children') && !JSON.stringify(await get('meta')).includes('demo-gita-children')
    }))
    assert.deepEqual(errors, [])
    console.log('PASS offline Tamil illustration, private bookmark, canceled swipe and release of paint buffers and asset URLs')
  } finally {
    await context.close()
  }
}

// Hold and cancel a real swipe while offline. Retain handles only in this test
// so removing a canvas without clearing the private print would be detected.
async function checkPrivateTurn(page) {
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', {
    type: 'touch' + type, touchPoints: x ? [{x, y:520}] : [],
  })
  const position = page.locator('#position')
  const before = await position.innerText()
  await touch('Start', 980)
  await touch('Move', 520)
  await page.locator('.paper-fold').waitFor()
  const sheets = await page.locator('#viewer canvas').elementHandles()
  assert.equal(sheets.length, 2)
  assert.ok(await page.evaluate(() => {
    const route = history.state.leafReader
    return route.privateToken && !route.cfi && !route.bookId
  }))
  await touch('Cancel')
  await page.locator('.paper-fold').waitFor({state:'detached'})
  for (const sheet of sheets) {
    assert.ok(await sheet.evaluate(canvas => !canvas.isConnected && canvas.width === 0))
    await sheet.dispose()
  }
  await cdp.detach()
  assert.equal(await position.innerText(), before)
  await page.locator('#bookmark.marked').waitFor()
}
