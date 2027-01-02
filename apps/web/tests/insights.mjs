import assert from 'node:assert/strict'
import { withStaleShelf } from './staleShelf.mjs'

// Populate the disposable 2.1 library before its worker is upgraded. Keep
// the real book ID and location, with deterministic time spans for the charts.
export async function seedHistory(page, id) {
  await page.evaluate(async id => {
    const {get, put} = await import('./src/storage/database.js')
    const {dayKey} = await import('./src/insights/history.js')
    const data = await get('meta')
    const now = new Date()
    function session(daysAgo, minutes, bookId) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, 12)
      return {id:'history-' + daysAgo, day:dayKey(day), bookId, seconds:minutes * 60}
    }
    data.sessions = [
      session(0, 10, id), session(1, 2, id), session(4, 5, 'demo-walden'),
      session(65, 9, 'demo-walden'), session(300, 19, 'demo-walden'),
    ]
    data.books.find(book => book.id === 'demo-walden').completed = true
    await put('meta', data)
  }, id)
}

async function closeFinished(page) {
  await page.locator('#dialog').waitFor({state:'hidden'})
  await page.waitForFunction(() => !history.state.leafReader.dialog)
}

export async function checkInsights({page, at, button, changeSize, opened, leave, before}) {
  await button('Reading insights').click()
  const bars = at('.activity-bars button')
  const target = at('.target-ring')
  const goal = page.getByLabel('Minutes per day', {exact:true})
  const metrics = at('.reading-numbers dd')
  assert.deepEqual(await metrics.allTextContents(), ['45 min','2 days','1','1'])
  assert.equal(await target.innerText(), '50%')
  assert.equal(await bars.count(), 14)
  assert.equal(await at('.activity-total strong').innerText(), '17 min')
  await bars.last().press('ArrowLeft')
  assert.match(await at('.activity-selection').innerText(), /2 min/)
  await page.keyboard.press('Home')
  assert.ok(await bars.first().evaluate(node => node === document.activeElement))
  await page.keyboard.press('End')
  assert.match(await at('.activity-selection').innerText(), /10 min/)
  await button('Previous interval').click()
  await button('Next interval').click()
  assert.ok(await button('Next interval').isDisabled())

  for (const [name,count,total] of [['8 weeks',8,'17 min'],['6 months',6,'26 min'],['14 days',14,'17 min']]) {
    await button(name).click()
    assert.equal(await bars.count(), count)
    assert.equal(await at('.activity-total strong').innerText(), total)
    await at('.activity-details summary').click()
    assert.equal(await at('.activity-details tbody tr').count(), count)
    for (let i=0; i<count; i++) {
      const label = await at('.activity-details tbody tr').nth(i).locator('th,td').allTextContents()
      assert.equal(await bars.nth(i).getAttribute('aria-label'), label.join(' · '))
    }
  }

  await button('Edit goal').click()
  assert.equal(await goal.inputValue(), '20')
  assert.ok(await goal.evaluate(node => document.activeElement === node))
  for (const value of ['0', '241', '2.5']) {
    await goal.fill(value)
    await button('Save goal').click()
    assert.equal(await goal.evaluate(node => node.validity.valid), false)
  }
  await page.goBack()
  await closeFinished(page)
  assert.match(await at('.rail .daily').innerText(), /10 of 20 min/)
  await button('Edit goal').click()
  await button('10 min').click()
  await withStaleShelf(page, async () => {
    await button('Save goal').click()
    await at('.goal-form [role=alert]').waitFor()
    assert.equal(await goal.inputValue(), '10')
    assert.ok(await goal.evaluate(node => node === document.activeElement))
    assert.equal(await page.evaluate(async () => {
      const {get} = await import('./src/storage/database.js')
      return (await get('meta')).prefs.goal
    }), 20)
  })
  await button('Save goal').click()
  await closeFinished(page)
  assert.equal(await at('.reading-target h2').innerText(), 'Daily goal reached')
  assert.match(await at('.rail .daily').innerText(), /10 of 10 min/)
  await page.reload()
  await at('.reading-target').waitFor()
  assert.equal(await target.innerText(), '100%')
  await changeSize(320)
  await button('8 weeks').click()
  await button('Edit goal').click()
  await goal.fill('25')
  await goal.press('Enter')
  await closeFinished(page)
  assert.equal(await bars.count(), 8)
  await button('Open navigation').click()
  assert.match(await at('.drawer .daily').innerText(), /10 of 25 min/)
  await button('Settings').click()
  await button('Daily goal · 25 min').click()
  await button('20 min').click()
  await button('Save goal').click()
  await closeFinished(page)
  await button('Daily goal · 20 min').waitFor()
  assert.ok(await button('Daily goal · 20 min').evaluate(node => node === document.activeElement))
  await button('Open navigation').click()
  await at('.drawer .daily').click()
  await target.waitFor()
  assert.equal(await target.innerText(), '50%')
  await page.setViewportSize({width:1366, height:900})
  const book = at('.reading-breakdown .open-tile').filter({hasText:'Tamil Sample'})
  assert.match(await at('.reading-breakdown .open-tile').first().innerText(), /Walden/)
  await book.click()
  await opened('#viewer iframe')
  await page.waitForFunction(cfi => history.state.leafReader.cfi === cfi, before.bookmark)
  await leave()
  await book.waitFor()
  assert.ok(await book.evaluate(node => node === document.activeElement))
  await button(/^My library/).click()
  await at('.tile').first().waitFor()
  console.log('PASS time ranges, accessible chart and table, goal validation, Settings, reload, sidebar and book return')
}

export async function checkPrivateHistory({page, at, button, before}) {
  await button('Reading insights').click()
  const state = await page.evaluate(async id => {
    const {get} = await import('./src/storage/database.js')
    const {dayKey, duration} = await import('./src/insights/history.js')
    const {sessions} = await get('meta')
    const today = sessions.filter(row => row.day === dayKey()).reduce((n,row) => n + row.seconds, 0)
    return {
      present: sessions.some(row => row.bookId === id),
      total: duration(sessions.reduce((n,row) => n + row.seconds, 0)),
      today,
    }
  }, before.id)
  assert.equal(state.present, false)
  assert.equal(await at('.reading-numbers dd').first().innerText(), state.total)
  assert.equal(Number(await at('.target-ring').getAttribute('aria-valuenow')), state.today)
  assert.equal(Number(await at('.rail .daily progress').getAttribute('value')), state.today)
  assert.doesNotMatch(await at('.insights').innerText(), /Tamil Sample/)
  assert.match(await at('.reading-breakdown').innerText(), /Walden/)
  console.log('PASS private reading excluded from totals, daily progress and source books')
}

export async function checkCalendar({page, button, at}) {
  await button('Reading insights').click()
  await at('.reading-breakdown .open-tile').filter({hasText:'Tamil Sample'}).waitFor()
  const metrics = at('.reading-numbers dd')
  assert.equal(await metrics.nth(1).innerText(), '2 days')
  // Run these last in the disposable browser. Advancing a calendar day must
  // clear today's minutes without losing yesterday's streak.
  const tomorrow = await page.evaluate(() => {
    const date = new Date()
    date.setDate(date.getDate()+1)
    date.setHours(0,0,10,0)
    return date.getTime()
  })
  await page.clock.setFixedTime(new Date(tomorrow))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await at('.target-ring[aria-valuenow="0"]').waitFor()
  assert.equal(await metrics.nth(1).innerText(), '2 days')
  assert.match(await at('.rail .daily').innerText(), /0 of 20 min/)
  await page.evaluate(async () => {
    const {get,put} = await import('./src/storage/database.js')
    const data = await get('meta')
    await put('meta', {...data, sessions:[]})
  })
  await page.reload()
  await at('.activity-empty').waitFor()
  assert.equal(await metrics.first().innerText(), '0 min')
  assert.equal(await metrics.nth(1).innerText(), '0 days')
  assert.equal(await at('.reading-breakdown .open-tile').count(), 0)
  assert.equal(await at('.activity-bars button').count(), 14)
  console.log('PASS restored book history, local day change, streak and empty state')
}
