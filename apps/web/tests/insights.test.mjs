import assert from 'node:assert/strict'
import test from 'node:test'
import { activity, readingReport, saveGoal } from '../src/readingReport.ts'
import { recordReading } from '../../../src/insights/time.js'

const row = (day, seconds, bookId = 'book') => ({day, seconds, bookId})

test('empty history has fixed, zero-filled calendar windows', () => {
  const report = readingReport({ sessions:[], omitted:[] }, '2028-03-31')
  assert.equal(report.streak, 0)
  assert.equal(report.today, 0)
  for (const [period, length, first] of [
    ['daily', 14, '2028-03-18'], ['weekly', 8, '2028-02-06'], ['monthly', 6, '2027-10'],
  ]) {
    const {rows, peak, total} = activity(report, period)
    assert.equal(rows.length, length)
    assert.equal(rows[0].key, first)
    assert.equal(peak, 0)
    assert.equal(total, 0)
  }
})

test('split reading across local midnight and count the streak only at one minute', () => {
  const sessions = []
  const start = new Date(2028, 1, 29, 23, 59).getTime()
  recordReading(sessions, 'book', start, start + 119000, start)
  const report = readingReport({sessions, omitted:[]}, '2028-03-01')
  assert.equal(report.streak, 1)
  assert.equal(report.today, 59)
  assert.deepEqual(activity(report,'monthly').rows.slice(-2), [
    {key:'2028-02', seconds:60}, {key:'2028-03', seconds:59},
  ])
  sessions.push(row('2028-03-01',1,'other'))
  assert.equal(readingReport({sessions, omitted:[]}, '2028-03-01').streak, 2)
})

test('exclude private, future and invalid rows and retain historical public totals', () => {
  const sessions = [row('2027-03-14',90), row('2027-03-13',60), row('2027-03-13',20),
    row('2027-03-14',3600,'private'), row('2021-02-01',51,'removed'), row('2027-03-15',90),
    row('2027-02-29',45), row('2027-03-13',NaN)]
  const report = readingReport({sessions, omitted:['private']}, '2027-03-14')
  assert.equal(report.total, 221)
  assert.equal(report.today, 90)
  assert.equal(report.perBook.get('book'), 170)
  assert.equal(report.perBook.has('private'), false)
  assert.equal(activity(report,'daily').total, 170)
  assert.deepEqual(activity(report,'weekly').rows.slice(-2), [
    {key:'2027-03-07', seconds:80}, {key:'2027-03-14', seconds:90},
  ])
})

test('validate goals, skip unchanged writes and roll back a failed save', async () => {
  let writes = 0
  const store = {prefs:{goal:20}, async save() { writes++ }}
  for (const input of [0,-5,1.5,241,NaN,Infinity]) await assert.rejects(saveGoal(store,input), RangeError)
  await saveGoal(store,20)
  assert.equal(writes,0)
  for (const minutes of [1,240]) {
    await saveGoal(store,minutes)
    assert.equal(store.prefs.goal, minutes)
  }
  assert.equal(writes,2)
  store.save = async () => { throw Error('storage full') }
  await assert.rejects(saveGoal(store, 30), /storage full/)
  assert.equal(store.prefs.goal, 240)
})
