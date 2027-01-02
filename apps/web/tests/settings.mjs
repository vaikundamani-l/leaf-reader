import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import JSZip from '../../../vendor/jszip.min.js'
import { withStaleShelf } from './staleShelf.mjs'

const button = (page, name) => page.getByRole('button', {name, exact:true})
async function download(page) {
  const pending = page.waitForEvent('download')
  await button(page, 'Export full backup').click()
  const file = await pending
  assert.equal(file.suggestedFilename(), 'leaf-backup.zip')
  return fs.readFile(await file.path())
}

async function choose(page, buffer) {
  const pending = page.waitForEvent('filechooser')
  await button(page, 'Restore backup').click()
  await (await pending).setFiles({ name:'leaf-backup.zip', mimeType:'application/zip', buffer })
}

async function closed(page) {
  await page.locator('#dialog').waitFor({state:'hidden'})
  await page.waitForFunction(() => !history.state.leafReader.dialog)
}

export async function classicBackup(page) {
  await page.locator('[data-view=settings]:visible').first().click()
  const bytes = await download(page)
  await page.locator('[data-view=library]:visible').first().click()
  await page.locator('#books .book-open').first().waitFor()
  return bytes
}

export async function checkPrivateBackup(page, backup, id) {
  await button(page, 'Settings').click()
  const zip = await JSZip.loadAsync(await download(page))
  const manifest = await zip.file('leaf.json').async('string')
  assert.equal(JSON.parse(manifest).version, 1)
  assert.ok(!manifest.includes(id) && !Object.keys(zip.files).some(name => name.includes(id)))
  assert.doesNotMatch(manifest, /Tamil Sample|Private reflection|A secret meaning|A secret leaf|private:book/)
  assert.match(manifest, /Local story/)
  assert.ok(JSON.parse(manifest).books.filter(book => !book.demo).every(book =>
    Object.keys(zip.files).some(name => name.startsWith('books/' + book.id + '.'))))
  await choose(page, backup)
  await page.locator('.library-backup [role=alert]').filter({hasText:'private books'}).waitFor()
  assert.equal(await page.locator('.restore-review').count(), 0)
  assert.ok(await page.evaluate(async id => {
    const {get} = await import('./src/storage/database.js')
    return !await get(id) && !JSON.stringify(await get('meta')).includes(id)
  }, id))
  console.log('PASS offline ZIP excludes private files and records and blocks conflicting 2.1 restores')
}

async function checkDevice(page) {
  // Chromium in headless mode has no actual install prompt or permission UI.
  await page.evaluate(() => {
    Object.defineProperties(navigator.storage, {
      estimate: { configurable:true, value:async () => ({ usage:2**21, quota:2**23 }) },
      persist: { configurable:true, value:async () => false },
    })
  })
  await button(page,'Refresh storage estimate').click()
  await page.getByText('2.0 MiB used').waitFor()
  assert.match(await page.locator('.storage-reading').innerText(), /6.0 MiB estimated available/)
  await button(page,'Request persistent storage').click()
  await page.getByText(/browser manages storage/).waitFor()
  await page.evaluate(() => {
    Object.defineProperties(navigator.storage, {
      estimate: { configurable:true, value:async () => { throw Error('unavailable') } },
      persist: { configurable:true, value:async () => true },
    })
    const prompt = new Event('beforeinstallprompt', {cancelable:true})
    prompt.prompt = () => { window.promptSeen = true }
    prompt.userChoice = Promise.resolve({outcome:'dismissed'})
    window.dispatchEvent(prompt)
  })
  await button(page,'Refresh storage estimate').click()
  await page.getByText(/Storage estimates are unavailable/).waitFor()
  await button(page,'Request persistent storage').click()
  await page.getByText(/Persistent storage enabled/).waitFor()
  await button(page,'Install app').click()
  assert.ok(await page.evaluate(() => window.promptSeen))
  await button(page,'Install app').click()
  await page.getByText(/Open your browser menu/).waitFor()
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')))
  await page.getByText('Leaf Reader is installed').waitFor()
  assert.equal(await button(page,'Install app').count(), 0)
}

// A clean profile tests an actual restore, independent of the in-place upgrade.
export async function checkRestore({browser, url, backup, before, readStored}) {
  const context = await browser.newContext({viewport:{width:1280,height:850}})
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const click = name => button(page,name).click()
  const review = page.locator('.restore-review')
  const empty = () => page.evaluate(async id => {
    const {get} = await import('./src/storage/database.js')
    return !await get(id) && !(await get('meta')).books.some(book => book.id === id)
  }, before.id)
  try {
    await page.goto(url)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await page.getByLabel('Search library').fill('Walden')
    await click('Options for Walden')
    await click('Save offline')
    await closed(page)
    await click('Settings')
    await context.setOffline(true)
    await page.reload()
    await page.getByText('0 imports · 1 saved catalogue book').waitFor()
    await checkDevice(page)
    await page.setViewportSize({width:320,height:660})
    await click('Customize appearance')
    await page.locator('.swatches button').filter({hasText:/^dark$/}).click()
    await page.keyboard.press('Escape')
    await closed(page)
    await page.locator('body.dark').waitFor()
    await click('Daily goal · 20 min')
    await click('30 min')
    await click('Save goal')
    await closed(page)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
    const bad = page.locator('.library-backup [role=alert]')
    const downloads = []
    const record = item => downloads.push(item.suggestedFilename())
    page.on('download', record)
    await withStaleShelf(page, async () => {
      await click('Export full backup')
      await bad.filter({hasText:'another tab'}).waitFor()
    })
    page.off('download', record)
    assert.deepEqual(downloads, [])
    await choose(page, Buffer.from('no ZIP'))
    await bad.filter({hasText:'Could not open'}).waitFor()
    const zip = await JSZip.loadAsync(backup)
    zip.remove('books/' + before.id + '.epub')
    await choose(page, await zip.generateAsync({type:'nodebuffer'}))
    await bad.filter({hasText:'missing a book'}).waitFor()
    assert.ok(await empty())

    await choose(page, backup)
    await review.waitFor()
    assert.deepEqual((await review.locator('dd').allTextContents()).slice(0,4), ['1','0','1','1'])
    assert.ok(await button(page,'Cancel').evaluate(node => node === document.activeElement))
    assert.ok(await review.evaluate(node => node.scrollWidth <= node.clientWidth))
    await page.goBack()
    await closed(page)
    assert.ok(await button(page,'Restore backup').evaluate(node => node === document.activeElement))
    assert.ok(await empty())
    await choose(page, backup)
    await review.getByRole('checkbox').uncheck()
    await withStaleShelf(page, async () => {
      await click('Merge backup')
      await review.getByRole('alert').filter({hasText:'another tab'}).waitFor()
      assert.ok(await review.getByRole('alert').evaluate(node => node === document.activeElement))
      assert.ok(await empty())
    })
    await click('Merge backup')
    await closed(page)
    await page.getByText(/Backup restored/).waitFor()
    await page.reload()
    await button(page,'Daily goal · 30 min').waitFor()
    await page.locator('body.dark').waitFor()
    assert.deepEqual(await readStored(page), before)
    await click('View offline books')
    assert.equal(await page.locator('.tile').count(), 2)
    await button(page,'Open Tamil Sample').waitFor()
    await button(page,'Open Walden').waitFor()
    await page.goBack()
    await choose(page, backup)
    await review.waitFor()
    assert.deepEqual(await review.locator('dd').allTextContents(), ['0','1','0','0','0'])
    await click('Merge backup')
    await closed(page)
    await button(page,'Daily goal · 20 min').waitFor()
    await page.locator('body:not(.dark)').waitFor()
    const exported = await JSZip.loadAsync(await download(page))
    const data = JSON.parse(await exported.file('leaf.json').async('string'))
    assert.equal(data.books.length, before.books)
    assert.equal(data.vocabulary.length, 1)
    assert.equal(data.annotations.length, 1)
    assert.equal(data.prefs.goal, 20)
    assert.equal(exported.file('books/demo-walden.epub'), null)
    assert.deepEqual(await exported.file('books/' + before.id + '.epub').async('uint8array'), Uint8Array.from(before.bytes))
    await page.reload()
    await button(page,'Daily goal · 20 min').waitFor()
    assert.deepEqual(await readStored(page), before)
    assert.deepEqual(errors, [])
    console.log('PASS offline 2.1 ZIP restore, mobile, preferences, storage, installation events, Back, invalid files, stale exports, retry and duplicates')
  } catch (error) {
    console.error((await page.locator('body').innerText()).slice(-750), errors)
    throw error
  } finally {
    await context.close()
  }
}
