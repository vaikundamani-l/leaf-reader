import assert from 'node:assert/strict'
import test from 'node:test'
import { nextReview, publicCards, saveWord, schedule } from '../src/wordStudy.ts'

const book = {id:'one', title:'தமிழ்'}
const word = () => ({id:'entry', word:'leaf', definition:'இலை', bookId:book.id})

test('use public IDs first, resolve unambiguous old titles, retain standalone lookups', () => {
  const books = [book, {id:'two', title:'Same'}, {id:'three', title:'Same'}]
  const vocabulary = [
    {...word(), book:'Old name'}, {book:'தமிழ்'}, {book:'Same'},
    {bookId:'three', book:'Same'}, {bookId:'missing', book:'தமிழ்'},
    {book:'Missing book'}, {book:'Dictionary'}, {book:'Translation'}, {word:'standalone'},
  ]
  const cards = publicCards({books, vocabulary})
  assert.deepEqual(cards.map(c => c.book?.id), ['one','one','three',undefined,undefined,undefined])
  assert.deepEqual(cards.map(c => c.title), ['தமிழ்','தமிழ்','Same','Dictionary','Translation','No source book'])
  assert.equal(cards[1].entry, vocabulary[1])
  assert.equal(vocabulary[1].bookId, undefined)
})

test('use local dates, preserve early practice, restart missed cards and cap intervals', () => {
  const entry = word()
  const today = new Date(2028,1,28,23,55)
  entry.review = nextReview(entry, true, today)
  assert.deepEqual(entry.review, {days:1, due:'2028-02-29'})
  assert.equal(nextReview(entry, true, today), entry.review)
  entry.review = nextReview(entry, true, new Date(2028,1,29))
  assert.deepEqual(entry.review, {days:3, due:'2028-03-03'})
  for (const days of [7,14,30,30]) {
    entry.review = nextReview(entry, true, new Date(entry.review.due + 'T12:00:00'))
    assert.equal(entry.review.days, days)
  }
  const missed = nextReview(entry, false, new Date(2028,11,31))
  assert.deepEqual(missed, {days:0, due:'2028-12-31'})
  assert.deepEqual(nextReview({review:missed}, true, new Date(2028,11,31)), {days:1, due:'2029-01-01'})
  assert.equal(schedule({review:{days:1, due:'2027-02-29'}}), undefined)
  assert.equal(schedule({review:{days:999, due:'2099-01-01'}}), undefined)
})

test('failed saves restore the original schedule and list order without reviving a moved word', async () => {
  const entry = word()
  const original = [word(),entry,word()]
  const store = {books:[book], vocabulary:[...original], async save() { throw Error('full') }}
  await assert.rejects(saveWord(store,entry,'known'), /full/)
  assert.equal(Object.hasOwn(entry,'review'), false)
  entry.review = {days:7,due:'2028-05-15'}
  await assert.rejects(saveWord(store,entry,'again'), /full/)
  assert.deepEqual(entry.review, {days:7,due:'2028-05-15'})
  await assert.rejects(saveWord(store,entry,'delete'), /full/)
  assert.deepEqual(store.vocabulary, original)
  assert.equal(store.vocabulary[1], entry)
  store.save = async () => {
    store.vocabulary = []
    throw Error('changed')
  }
  await assert.rejects(saveWord(store,entry,'delete'), /changed/)
  assert.deepEqual(store.vocabulary, [])
  await assert.rejects(saveWord(store,entry,'known'), /no longer available/)
})
