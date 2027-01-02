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
const page = await browser.newPage({viewport:{width:1280, height:800}, reducedMotion:'reduce'})
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.setDefaultTimeout(12000)
const at = selector => page.locator(selector)
const button = name => page.getByRole('button', {name, exact:true})
const key = name => page.keyboard.press(name)
const focused = selector => page.waitForFunction(css => document.activeElement.matches(css), selector)
const closed = () => page.waitForFunction(() => !document.querySelector('#dialog').open && !history.state.leafReader.dialog)
try {
  await page.goto('http://127.0.0.1:' + server.address().port + '/leaf-reader/')
  await button('Import books').waitFor()
  await key('Tab')
  await focused('.skip-link')
  await key('Enter')
  await focused('[role=main]')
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
  assert.deepEqual(errors, [])
  console.log('PASS', name, browser.version(), 'keyboard, navigation, import, EPUB frame, Classic and RealBook tools')
} catch (error) {
  console.error(name, await page.evaluate(() => document.activeElement.outerHTML.slice(0,120)), errors.slice(0,3))
  throw error
} finally {
  await browser.close()
  server.closeAllConnections()
  server.close()
}
