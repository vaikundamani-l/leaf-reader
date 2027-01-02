import { classicBackup, checkPrivateBackup, checkRestore } from './settings.mjs'
import { checkNotebook, checkPrivateExports } from './notebook.mjs'
import { saveLookup, seedWords, checkVocabulary, checkPrivateWords } from './vocabulary.mjs'
import { seedHistory, checkInsights, checkPrivateHistory, checkCalendar } from './insights.mjs'
import { checkCollections } from './collections.mjs'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { chromium } from 'playwright-core'
import site from '../../../scripts/site.cjs'
import samples from '../../../tests/support/formats.cjs'

// Serve both builds on the exact same disposable origin and project subpath.
// Switch the server without resetting the worker, IndexedDB or browser history.
const dist = path.resolve(import.meta.dirname, '../dist')
const classic = process.env.LEAF_CLASSIC_DIR ? path.resolve(process.env.LEAF_CLASSIC_DIR) : site.root
const files = site.siteFiles()
let react = false
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const prefix = '/leaf-reader/'
  const file = decodeURIComponent(url.pathname.slice(prefix.length)) || 'index.html'
  const root = react ? dist : classic
  const absolute = path.resolve(root, file)
  if (!url.pathname.startsWith(prefix) || !absolute.startsWith(root + path.sep) ||
      (!react && !files.has(file)) || !fs.statSync(absolute, { throwIfNoEntry: false })?.isFile()) {
    return res.writeHead(404).end()
  }
  res.setHeader('Content-Type', site.types[path.extname(file)] || 'application/octet-stream')
  res.setHeader('Cache-Control', 'no-cache')
  fs.createReadStream(absolute).pipe(res)
})

const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome',
  args: ['--disable-dev-shm-usage'],
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const url = 'http://127.0.0.1:' + server.address().port + '/leaf-reader/'
const context = await browser.newContext({viewport: {width: 1366, height: 900}, hasTouch: true})
const page = await context.newPage()
const errors = []
page.setDefaultTimeout(12000)
page.on('pageerror', error => errors.push(error.message))
page.on('console', item => {
  if (item.type() !== 'error') return
  // The unmodified 2.1 seed still uses the old vendored EPUB.js.
  if (!react && item.location().url.endsWith('/vendor/epub.min.js') &&
      item.text().includes('Permissions policy violation: unload')) return
  errors.push(item.text() + ' ' + item.location().url)
})
const at = selector => page.locator(selector)
const button = name => page.getByRole('button', {name, exact: true})
const opened = async selector => {
  await at('#reader').waitFor()
  await at('#reader-loading').waitFor({state: 'hidden'})
  await at(selector).first().waitFor()
}
const leave = async () => {
  await at('#close-reader').click()
  await at('#reader').waitFor({state: 'hidden'})
}
const readStored = (target = page) => target.evaluate(async () => {
  const {get} = await import('./src/storage/database.js')
  const data = await get('meta')
  const entry = data.books.find(book => book.title === 'Tamil Sample')
  return {
    books: data.books.length, id: entry.id, cfi: entry.cfi, favorite: entry.favorite,
    bookmark: data.annotations.find(note => note.bookId === entry.id)?.cfi,
    bytes: Array.from(new Uint8Array(await get(entry.id))),
  }
})
const fixture = (name, buffer) => ({name, mimeType:'application/octet-stream', buffer})
const changeSize = async width => {
  await page.setViewportSize({width, height: 844})
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))))
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
}
try {
  await page.goto(url)
  await at('#books .book-open').first().waitFor()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  const tamil = Buffer.from('தமிழ் கதைகள்\n\nA chapter for reading.\n\n'.repeat(220))
  await at('#files').setInputFiles(fixture('Tamil Sample.txt', tamil))
  const old = at('#books article').filter({hasText:'Tamil Sample'}).first()
  await old.locator('.book-meta button').first().click()
  await old.locator('.book-open').click()
  await opened('#viewer iframe')
  await page.waitForFunction(() => !!history.state.leafReader.cfi)
  await saveLookup(page)
  const first = await page.evaluate(() => history.state.leafReader.cfi)
  await at('#next').click()
  await page.waitForFunction(start => history.state.leafReader.cfi !== start, first)
  await at('#bookmark').click()
  await at('#bookmark.marked').waitFor()
  await leave()
  const before = await readStored()
  assert.ok(before.favorite && before.bookmark && before.cfi && before.bytes.length)
  assert.equal(before.cfi, before.bookmark)
  console.log('PASS classic shelf seeded with real Tamil text, position, bookmark and favorite')

  const backup = await classicBackup(page)
  await seedWords(page, before.id)
  await seedHistory(page, before.id)
  react = true
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    const changed = new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(true), {once:true}))
    await reg.update()
    return Promise.race([changed, new Promise((_, reject) => setTimeout(() => reject(Error('Upgrade timed out')), 20000))])
  })
  await context.setOffline(true)
  await page.reload()
  await at('.workspace .tile').first().waitFor()
  assert.deepEqual(await readStored(), before)
  assert.equal(await at('.shelf-label [role=status]').innerText(), String(before.books))
  await checkInsights({page, at, button, changeSize, opened, leave, before})
  await at('.find input').fill('Bookmark at')
  await at('.matches button').filter({hasText: 'Tamil Sample'}).click()
  await opened('#viewer iframe')
  await page.waitForFunction(() => !!history.state.leafReader.cfi)
  assert.ok(await page.evaluate(() => document.querySelector('#viewer iframe').contentDocument.body.textContent.includes('தமிழ்')))
  assert.equal(await page.evaluate(() => history.state.leafReader.cfi), before.cfi)
  await at('#bookmark.marked').waitFor()
  await at('#realbook-toggle').click()
  await at('#reader.realbook').waitFor()
  await page.waitForFunction(() => document.querySelector('#viewer iframe')?.clientWidth > 0)
  await at('#realbook-toggle').evaluate(node => node.click())
  await at('#reader:not(.realbook)').waitFor()
  await leave()
  await button('Clear all').click()
  console.log('PASS offline same-origin upgrade, unchanged metadata and file bytes, Classic and RealBook')
  for (const width of [320, 390, 500, 768, 1280, 1440]) {
    await changeSize(width)
    assert.ok(await page.evaluate(() => {
      const cover = document.querySelector('.spotlight .jacket').getBoundingClientRect()
      const cycle = document.querySelector('.cycle').getBoundingClientRect()
      return cover.bottom < cycle.top || cover.right < cycle.left
    }), 'Cover must clear navigation at ' + width)
  }
  await changeSize(390)
  await at('#theme-toggle').click()
  await at('body.dark').waitFor()
  await at('#theme-toggle').click()
  await at('body:not(.dark)').waitFor()
  await button('Import books').click()
  assert.deepEqual(await at('#import-menu button').allTextContents(), ['Choose files','Web Reader'])
  await button('Web Reader').click()
  await at('.web-import').waitFor()
  await at('#dismiss').click()
  await page.waitForFunction(() => !history.state.leafReader.dialog)
  await button('Import books').click()
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), button('Choose files').click()])
  await picker.setFiles(Object.entries(await samples()).map(([name,data]) => fixture(name,data)))
  await button('Open Quiet').waitFor()
  assert.equal(await at('.shelf-label [role=status]').innerText(), String(before.books+7))
  for (const [title, selector] of [
    ['Markdown', '#viewer iframe'], ['Local story', '#viewer iframe'], ['Notes', '#viewer iframe'],
    ['Document', '.page-stage canvas'], ['Panels', '.page-stage img'], ['Silence', 'audio'], ['Quiet', 'audio'],
  ]) {
    await button('Open '+title).click()
    if (selector === 'audio') {
      await button('Play').waitFor()
      await page.waitForFunction(() => document.querySelector('audio')?.duration > 0)
      await button('Play').click()
      await page.waitForFunction(() => document.querySelector('audio')?.currentTime > 0)
    } else await opened(selector)
    if (title === 'Notes') {
      await at('#bookmark').click()
      await at('#bookmark.marked').waitFor()
    }
    if (title === 'Markdown') {
      await page.waitForFunction(() => !!document.querySelector('#viewer iframe')?.contentDocument?.querySelector('table td'))
    }
    if (title === 'Document') {
      await button('Zoom in').click()
      await button('Search').click()
      await at('.page-find input').fill('garden')
      await button('Find').click()
      await at('#dialog-body .stack button').first().click()
      await page.waitForFunction(() => !history.state.leafReader.dialog)
      await at('.page-number').filter({hasText:'2 / 2'}).waitFor()
      await button('Bookmark page').click()
      await at('.page-tools button[aria-pressed=true]').waitFor()
    }
    await leave()
  }
  console.log('PASS phone layout, two-option import, offline document, PDF, CBZ and audio engines')
  // Reopen a linked story entirely offline, including return navigation.
  async function saveStory(slug, html) {
    await button('Import books').click()
    await button('Web Reader').click()
    await at('.web-import input[type=url]').fill('https://stories.example.com/' + slug)
    await at('.web-import input[type=file]').setInputFiles(fixture('article.html', Buffer.from(html)))
    await button('Save and read').click()
    await opened('#viewer iframe')
  }
  await saveStory('second', '<article><h1>Second</h1><p>The second chapter is available offline.</p></article>')
  await leave()
  await saveStory('first', '<article><h1>First</h1><p>This first story links to another saved book.</p>' +
    '<a href="/second">Read the next story</a></article>')
  await page.frameLocator('#viewer iframe').first().getByText('Read the next story').click()
  await page.waitForFunction(() => document.querySelector('#reader-title')?.textContent === 'Second')
  await opened('#viewer iframe')
  await at('#reader-back').evaluate(node => node.click())
  await page.waitForFunction(() => document.querySelector('#reader-title')?.textContent === 'First')
  await opened('#viewer iframe')
  await leave()
  console.log('PASS saved HTML in Web Reader, offline linked stories and Back')

  await checkCollections({ page, button, at, changeSize, readStored })
  await checkNotebook({ page, before, button, at, opened, leave, changeSize })
  await checkVocabulary({ page, button, at, changeSize })
  await button('List view').click()
  await at('.tiles.rows').waitFor()
  await button('Filters').click()
  await at('#filter-menu select').nth(1).selectOption('PDF')
  await button('Done').click()
  assert.equal(await at('.tile').count(), 1)
  await button('Clear all').click()
  await at('.find input').fill('சட்டம்')
  assert.ok(await at('.tile').count() > 0)
  await button('Clear all').click()
  await button('Open navigation').click()
  await button('Favorites').click()
  await button('Open Tamil Sample').waitFor()
  assert.equal(await at('.tile').count(), 1)
  await at('.find input').fill('Bookmark at')
  assert.equal(await at('.matches button').count(), 1)
  await button('Clear all').click()
  await at('.find input').fill('Tamil Sample')
  await button('Options for Tamil Sample').click()
  await button('Move to Private Library').click()
  const passwords = at('#dialog input[type=password]')
  for (const field of [0,1]) await passwords.nth(field).fill('test-only-private')
  await at('#dialog form button').click()
  await at('#dialog').waitFor({state:'hidden'})
  assert.equal(await at('.find input').inputValue(), '')
  await at('.find input').fill('Bookmark at')
  assert.equal(await at('.matches').count(), 0)
  await page.reload()
  await at('.vacant').waitFor()
  await changeSize(1200)
  await button('Private Library').click()
  await passwords.first().fill('test-only-private')
  await button('Unlock').click()
  await at('.private-row').first().waitFor()
  await at('.private-row button').first().click()
  await opened('#viewer iframe')
  assert.ok(!JSON.stringify(await page.evaluate(() => history.state)).includes(before.id))
  await leave()
  assert.ok(!(await at('body').innerText()).includes('Tamil Sample'))
  await button('Collections').click()
  await button('New collection').click()
  await page.getByLabel('Find books to add').fill('Tamil Sample')
  await at('.group-books').getByText('No matching books.').waitFor()
  await page.getByLabel('Find books to add').clear()
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !history.state.leafReader.dialog)
  await button('Notebook').click()
  await at('.journal h1').waitFor()
  assert.ok(!(await at('.journal').innerText()).includes('Tamil Sample'))
  await checkPrivateExports(page, before.id)
  await checkPrivateHistory({page, at, button, before})
  await checkPrivateBackup(page, backup, before.id)
  await checkPrivateWords({ page, button, at, passwords })
  await button('Settings').click()
  await button('Export full backup').waitFor()
  console.log('PASS filters, view changes, favorites, encrypted move, offline unlock, lock, notebook and backup UI')
  await checkCalendar({page, button, at})
  await checkRestore({browser, url, backup, before, readStored})
  assert.deepEqual(errors, [])
} catch (error) {
  console.error((await at('body').innerText()).slice(0, 440), errors.slice(0,3))
  throw error
} finally {
  await browser.close()
  server.closeAllConnections()
  server.close()
}
