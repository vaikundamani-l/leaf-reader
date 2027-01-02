// Exercise real keyboard events against the built site, on a disposable origin.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import path from 'node:path'
import { chromium, firefox, webkit } from 'playwright-core'
import { readerServer } from './readerServer.mjs'

const name = process.env.LEAF_BROWSER || 'chromium'
const engine = { chromium, firefox, webkit }[name]
const browser = await engine.launch({
  executablePath: name === 'chromium' ? process.env.CHROME_BIN || '/usr/bin/google-chrome'
    : name === 'webkit' ? process.env.WEBKIT_BIN : undefined,
})
const server = readerServer(() => path.resolve(import.meta.dirname, '../dist'))
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const errors = []
async function openShelf(viewport, hasTouch) {
  const tab = await browser.newPage({viewport, hasTouch, reducedMotion:'reduce'})
  tab.on('pageerror', error => errors.push(error.message))
  tab.setDefaultTimeout(15000)
  await tab.goto('http://127.0.0.1:' + server.address().port + '/leaf-reader/')
  await tab.getByRole('button', {name:'Import books'}).waitFor()
  return tab
}
let page
const at = selector => page.locator(selector)
const button = name => page.getByRole('button', {name, exact:true})
const key = name => page.keyboard.press(name)
const focused = selector => page.waitForFunction(css => document.activeElement.matches(css), selector)
const closed = () => page.waitForFunction(() => !document.querySelector('#dialog').open && !history.state.leafReader.dialog)
try {
  page = await openShelf({width:1280, height:800}, false)
  await key('Tab')
  await focused('.skip-link')
  await key('Enter')
  await focused('[role=main]')
  for (const width of [320, 360, 390, 535, 700, 768, 870]) {
    await page.setViewportSize({width, height:720})
    assert.ok(await page.evaluate(() => {
      const targets = document.querySelectorAll('.hamburger, .layout-pick button, .tile-actions button, .cycle button')
      return document.documentElement.scrollWidth <= innerWidth && document.querySelector('.find input').clientWidth >= 80 &&
        Array.from(targets).every(node => node.offsetWidth >= 40 && node.offsetHeight >= 40)
    }), 'Mobile shelf controls at ' + width)
  }
  await page.setViewportSize({width:1280,height:800})
  await at('.load-more').press('Enter')
  await focused('.tile:nth-child(25) .open-tile')
  await key('/')
  await focused('.find input')
  await page.setViewportSize({width:320,height:640})
  await button('Open navigation').press('Enter')
  await focused('.drawer [aria-current=page]')
  await key('Escape')
  await focused('.hamburger')
  await at('.drawer:not([open]) > div:empty').waitFor({state:'attached'})
  await key('Enter')
  await button('Notebook').press('Enter')
  await focused('[role=main][aria-label=Notebook]')
  await button('Import books').press('Enter')
  await focused('#import-menu button:first-child')
  await key('Tab')
  await focused('#import-menu button:last-child')
  await key('Enter')
  await focused('.web-import input[type=url]')
  await key('Escape')
  await closed()
  await focused('.import-menu > button')
  await button('Open navigation').press('Enter')
  await at('.drawer .rail-group button').first().press('Enter')
  const opener = '[data-book-id="demo-room"] .open-tile'
  await at(opener).first().press('Enter')
  await page.waitForFunction(() => document.querySelector('#viewer iframe[title]')?.contentDocument?.body &&
    document.querySelector('#position').textContent.includes('p. 1/'))
  for (const real of [false, true]) {
    if (real) {
      await at('#realbook-toggle').press('Enter')
      await at('#reader.realbook').waitFor()
      await at('#realbook-toggle[aria-busy]').waitFor({state:'detached'})
      await page.waitForFunction(() => {
        const frame = document.querySelector('#viewer iframe')
        return frame?.contentDocument?.body && Math.abs(frame.clientHeight - document.querySelector('.reader-mount').clientHeight) <= 1
      })
      await key('Tab')
      await focused('#close-reader')
    }
    await at('#reader-more').focus()
    await focused('#reader-more')
    await key('Enter')
    await focused('#search-book')
    await key('Tab')
    await focused('#tts')
    await key('Escape')
    await focused('#reader-more[aria-expanded=false]')
    await key('Enter')
    await focused('#search-book')
    await key('Enter')
    await at('#dialog[open] input').first().waitFor()
    await key('Escape')
    await closed()
    await focused('#reader-more')
  }
  await at('#close-reader').press('Enter')
  await focused(opener)
  // A touch device may enter fullscreen automatically and reserve Escape.
  // Exercise it separately from desktop keyboard navigation.
  await page.close()
  page = await openShelf({width:320, height:640}, true)
  await at('#theme-toggle').tap()
  await at('body.dark').waitFor()
  await at('#files').setInputFiles({
    name:'Tamil.txt', mimeType:'text/plain',
    buffer:Buffer.from('தமிழ் கதைகள். அன்பும் கருணையும் கதையின் கருப்பொருளாகும்.\n\n'.repeat(65)),
  })
  await button('Open Tamil').tap()
  await at('#viewer iframe[title]').first().waitFor()
  await at('#appearance').tap()
  await button('Large print').tap()
  await at('#dismiss').tap()
  await closed()
  for (const columns of [1, 2]) {
    if (columns === 2) {
      await at('#realbook-toggle').tap()
      await at('#reader.realbook').waitFor()
      await at('#realbook-toggle[aria-busy]').waitFor({state:'detached'})
    }
    await page.waitForFunction(expected => {
      const frame = document.querySelector('#viewer iframe')
      const body = frame?.contentDocument?.body
      if (!body?.textContent.includes('தமிழ் கதைகள்')) return false
      const style = frame.contentWindow.getComputedStyle(body)
      // EPUB.js reserves a gutter on each page of a spread.
      const width = parseFloat(style.columnWidth) * expected + (expected === 2 ? 2 * parseFloat(style.columnGap) : 0)
      return style.fontSize === '24px' && Math.abs(width - document.querySelector('.reader-mount').clientWidth) <= 2
    }, columns)
  }
  // Touch the middle of the spread. The app must handle this even when
  // the browser suppresses events inside a sandboxed chapter.
  const location = await page.evaluate(() => history.state.leafReader.cfi)
  // Fullscreen browsers can use a different size than the initial viewport.
  await button('Reading controls').tap()
  await at('#book-spine[aria-expanded=true]').waitFor()
  await button('Return to Classic').waitFor()
  assert.equal(await page.evaluate(() => history.state.leafReader.cfi), location)
  await button('Return to Classic').tap()
  await at('#reader:not(.realbook)').waitFor()
  await at('#book-spine').waitFor({state:'hidden'})
  assert.deepEqual(errors, [])
  console.log('PASS', name, browser.version(), 'keyboard, navigation, import, EPUB frame, Classic and RealBook tools, mobile controls and Tamil large print')
} catch (error) {
  console.error(name, await page?.evaluate(() => document.activeElement.outerHTML.slice(0,120)).catch(() => ''), errors.slice(0,3))
  throw error
} finally {
  await browser.close()
  server.closeAllConnections()
  server.close()
}
