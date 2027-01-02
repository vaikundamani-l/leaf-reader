import assert from 'node:assert/strict'
import { output } from './download.mjs'

// Use the actual classic selection and save flow without sending text off-device.
export async function saveLookup(page) {
  const endpoint = 'https://api.dictionaryapi.dev/**'
  await page.route(endpoint, route => route.fulfill({
    headers: {'Access-Control-Allow-Origin':'*'},
    json: [{meanings:[{definitions:[{definition:'A secret meaning'}]}]}],
  }))
  await page.frameLocator('#viewer iframe').first().locator('body').evaluate(body => {
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const text = walker.currentNode
      const offset = text.textContent.indexOf('reading')
      if (offset < 0) continue
      window.getSelection().setBaseAndExtent(text, offset, text, offset + 7)
      return
    }
    throw Error('Missing dictionary test word')
  })
  await page.locator('[data-selection=dictionary]').click()
  await page.getByRole('button', {name:'Save to vocabulary'}).click()
  await page.locator('#toast').filter({hasText:'Word saved'}).waitFor()
  await page.locator('#dismiss').click()
  await page.waitForFunction(() => !history.state.leafReader.dialog)
  await page.unroute(endpoint)
}

// Model an older title-only entry, a stale source and a second book spanning
// more than a batch. Only disposable browser data is changed.
export async function seedWords(page, id) {
  await page.evaluate(async id => {
    const {get, put} = await import('./src/storage/database.js')
    const data = await get('meta')
    const saved = data.vocabulary.find(item => item.bookId === id && item.word === 'reading')
    if (!saved) throw Error('2.1 lookup was not saved')
    data.vocabulary.push(
      {id:'legacy', book:'Tamil Sample', word:'இலை', definition:'A secret leaf', created:1},
      {id:'stale', bookId:'missing-id', book:'Walden', word:'orphan', definition:'Hidden source'},
      {id:'delete-me', word:'Temporary', definition:'Remove this word'},
    )
    for (let i = 1; i <= 32; i++) {
      data.vocabulary.push({id:'w'+i, book:'Walden', bookId:'demo-walden', word:'Word '+i,
        definition:'Definition '+i, created:i})
    }
    await put('meta', data)
  }, id)
}

async function closed(page) {
  await page.locator('#dialog').waitFor({state:'hidden'})
  await page.waitForFunction(() => !history.state.leafReader.dialog)
}

export async function checkVocabulary({page,button,at,changeSize}) {
  await at('.find input').fill('secret')
  assert.equal(await at('.matches').getByText('Vocabulary').count(), 2)
  await button('Clear all').click()
  await button('Open navigation').click()
  await button('Vocabulary').click()
  await at('.word-grid article').first().waitFor()
  await changeSize(320)
  assert.equal(await at('.word-grid article').count(), 30)
  assert.equal(JSON.parse(await output(page, 'JSON (.json)')).length, 35)
  await button('Show more words').click()
  assert.equal(await at('.word-grid article').count(), 35)
  assert.doesNotMatch(await at('.wordbook').innerText(), /orphan/)
  const search = page.getByLabel('Search words and meanings')
  const source = page.getByLabel('Source book', {exact:true})
  await source.selectOption({label:'Tamil Sample'})
  await search.fill('இலை')
  assert.equal(await at('.word-grid article').count(), 1)
  const md = await output(page, 'Markdown (.md)')
  assert.ok(md.includes('## இலை') && md.includes('A secret leaf') && !md.includes('A secret meaning'))
  await search.clear()
  await button('Practice').click()
  const prompt = at('.practice-card h3')
  await prompt.waitFor()
  assert.equal(await prompt.innerText(), 'reading')
  assert.equal(await at('.practice-card p').count(), 0)
  assert.ok(await button('Show meaning').evaluate(node => document.activeElement === node))
  await page.keyboard.press('Enter')
  await at('.practice-card p').filter({hasText:'A secret meaning'}).waitFor()
  assert.ok(await at('#dialog').evaluate(node => node.scrollWidth <= node.clientWidth))
  const next = await at('#practice-due time').getAttribute('datetime')
  assert.match(next, /^\d{4}-\d{2}-\d{2}$/)

  // Force a genuine stale-shelf rejection in this disposable database.
  const epoch = await page.evaluate(async () => {
    const {get, put} = await import('./src/storage/database.js')
    const current = await get('shelf:epoch')
    await put('shelf:epoch', 'test-other-tab')
    return current
  })
  await button('Got it').click()
  await at('.practice-round [role=alert]').waitFor()
  assert.equal(await prompt.innerText(), 'reading')
  await page.evaluate(async epoch => {
    const {put, remove} = await import('./src/storage/database.js')
    if (epoch === undefined) await remove('shelf:epoch')
    else await put('shelf:epoch', epoch)
  }, epoch)
  await button('Review again').click()
  await at('.practice-card h3').filter({hasText:'இலை'}).waitFor()
  await button('Show meaning').click()
  await button('Got it').click()
  await at('.practice-card h3').filter({hasText:'reading'}).waitFor()
  await button('Show meaning').click()
  await button('Got it').click()
  await button('Done').click()
  await closed(page)
  await page.reload()
  await button(/^Upcoming/).click()
  assert.equal(await at('.word-grid time').count(), 2)
  const words = JSON.parse(await output(page, 'JSON (.json)'))
  assert.deepEqual(words.map(row => row.review.days), [1,1])
  assert.equal(words.find(row => row.word === 'reading').review.due, next)
  await button('Practice').click()
  await page.goBack()
  await closed(page)
  await button(/^Due now/).click()
  await search.fill('Temporary')
  page.once('dialog', dialog => dialog.dismiss())
  await button('Delete Temporary').click()
  page.once('dialog', dialog => dialog.accept())
  await button('Delete Temporary').click()
  await at('.wordbook[aria-busy=false] .vacant').waitFor()
  await page.reload()
  await changeSize(1200)
  await search.fill('Temporary')
  await at('.wordbook .vacant').waitFor()
  assert.ok(await button('Practice').isDisabled())
  await button(/^My library/).click()
  await changeSize(390)
  console.log('PASS 2.1 lookup, legacy word, filtered practice, repeat queue, scheduling, exports and deletion')
}

export async function checkPrivateWords({page,button,at,passwords}) {
  await button('Vocabulary').click()
  const rows = JSON.parse(await output(page, 'JSON (.json)'))
  assert.equal(rows.length, 32)
  assert.ok(rows.every(row => row.bookId === 'demo-walden'))
  const md = await output(page, 'Markdown (.md)')
  assert.ok(md.includes('Definition 1') && md.includes('Definition 32'))
  for (const text of [md, JSON.stringify(rows), await at('.wordbook').innerText()]) {
    assert.doesNotMatch(text, /secret|Tamil Sample|இலை|orphan/)
  }
  await button('Practice').click()
  await at('.practice-card').waitFor()
  assert.match(await at('.practice-progress').innerText(), /of 32/)
  await page.keyboard.press('Escape')
  await closed(page)
  await button(/^My library/).click()
  await at('.find input').fill('secret')
  assert.equal(await at('.matches').count(), 0)
  await button('Private Library').click()
  await passwords.first().fill('test-only-private')
  await button('Unlock').click()
  page.once('dialog', dialog => dialog.accept())
  await button('Move back').click()
  await closed(page)
  await button('Vocabulary').click()
  await button(/^Upcoming/).click()
  const restored = JSON.parse(await output(page, 'JSON (.json)'))
  assert.deepEqual(restored.map(row => row.word).sort(), ['reading','இலை'])
  assert.ok(restored.every(row => row.review.days === 1))
  console.log('PASS ordinary vocabulary, shelf search, practice and exports exclude moved words, restore retains dates')
}
