import assert from 'node:assert/strict'
import fs from 'node:fs/promises'

async function output(page, label) {
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: label, exact: true }).click()
  const file = await pending
  return fs.readFile(await file.path(), 'utf8')
}

export async function checkNotebook({ page, before, button, at, opened, leave, changeSize }) {
  // Add a highlight alongside the genuine 2.1 bookmark and the PDF bookmark.
  await page.evaluate(async id => {
    const { get, put } = await import('./src/storage/database.js')
    const data = await get('meta')
    const mark = data.annotations.find(entry => entry.bookId === id)
    data.annotations.push({...mark, id:'test-highlight', type:'highlight', text:'Sample highlight'})
    await put('meta', data)
  }, before.id)
  await page.reload()
  await button('Open navigation').click()
  await button('Notebook').click()
  await at('.journal article').first().waitFor()
  // Match the original pagination before comparing the exact saved location.
  await page.setViewportSize({width:1366, height:900})
  await page.getByLabel('Source book', {exact:true}).selectOption(before.id)
  await page.getByLabel('Type', {exact:true}).selectOption('bookmark')
  await button('Go to passage').click()
  await opened('#viewer iframe')
  await page.waitForFunction(cfi => history.state.leafReader.cfi === cfi, before.bookmark)
  await leave()
  await changeSize(320)
  const card = at('.journal article').filter({hasText:'Tamil Sample'}).filter({hasText:'Bookmark at'})
  await card.getByText('Edit note').click()
  await page.getByLabel('Note', {exact:true}).fill('தமிழ்\nPrivate reflection')
  await button('Save note').click()
  await card.locator('.reflection').waitFor()
  await at('.journal[aria-busy=false]').waitFor()
  await page.reload()
  await page.getByLabel('Type', {exact:true}).selectOption('note')
  await page.getByLabel('Search saved passages').fill('தமிழ்')
  assert.equal(await at('.journal article').count(), 1)
  const rows = JSON.parse(await output(page, 'JSON (.json)'))
  assert.deepEqual(rows.map(row => row.bookId), [before.id])
  assert.equal(rows[0].note, 'தமிழ்\nPrivate reflection')
  const md = await output(page, 'Markdown (.md)')
  assert.ok(md.includes('> தமிழ்\n> Private reflection') && !md.includes('Document'))
  await button('Clear filters').click()
  await page.getByLabel('Type', {exact:true}).selectOption('highlight')
  await at('.journal summary').click()
  await button('Blue').click()
  await at('.journal[aria-busy=false]').waitFor()
  await page.reload()
  const highlight = at('.journal article').filter({hasText:'Sample highlight'})
  await highlight.locator('summary').click()
  assert.equal(await button('Blue').getAttribute('aria-pressed'), 'true')
  page.once('dialog', dialog => dialog.accept())
  await highlight.getByText('Delete').click()
  await at('.journal[aria-busy=false]').waitFor()
  await page.reload()
  await card.waitFor()
  assert.equal(await highlight.count(), 0)
  await changeSize(1200)
  await button(/^My library/).click()
  await changeSize(390)
  console.log('PASS offline Notebook navigation, editing, filtering, exports, colors and deletion')
}

export async function checkPrivateExports(page, id) {
  const rows = JSON.parse(await output(page, 'JSON (.json)'))
  assert.ok(rows.length && rows.every(row => row.bookId !== id))
  const md = await output(page, 'Markdown (.md)')
  assert.ok(md.includes('Document'))
  for (const text of [JSON.stringify(rows), md]) assert.doesNotMatch(text, /Private reflection|Tamil Sample/)
  console.log('PASS private title and note excluded from both ordinary exports')
}
