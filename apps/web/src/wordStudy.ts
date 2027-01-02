import { dayKey } from '../../../src/insights/history.js'
import type { Book, Runtime, Word } from './runtime'

type Shelf = Pick<Runtime['store'], 'books' | 'vocabulary'>
type Writer = Shelf & Pick<Runtime['store'], 'save'>
export type Card = { entry: Word; book?: Book; title: string }

// Resolve against the full ordinary shelf before applying search or filters.
// A stale ID must never fall back to a different book with the same title.
export function publicCards({ books, vocabulary }: Shelf): Card[] {
  const ids = new Map(books.map(book => [book.id, book]))
  const titles = new Map<string, Book | undefined>()
  for (const book of books) titles.set(book.title, titles.has(book.title) ? undefined : book)
  const cards: Card[] = []
  for (const entry of vocabulary) {
    const book = entry.bookId ? ids.get(entry.bookId) : entry.book && titles.get(entry.book)
    if (book) cards.push({ entry, book, title: book.title })
    else if (!entry.bookId && (!entry.book || entry.book === 'Dictionary' || entry.book === 'Translation')) {
      cards.push({ entry, title: entry.book || 'No source book' })
    }
  }
  return cards
}

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium' })
export const displayDay = (date: string) => dateFormat.format(new Date(date + 'T12:00:00'))

// Review dates are local calendar days. Additional practice before a due date
// never postpones that review. Missed words return to the end of this session.
const intervals = [0, 1, 3, 7, 14, 30]
export function schedule(entry: Word) {
  const review = entry.review
  if (review && intervals.includes(review.days) && typeof review.due === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(review.due) && dayKey(new Date(review.due + 'T12:00:00')) === review.due) {
    return review
  }
}

export function nextReview(entry: Word, known: boolean, now = new Date()) {
  const current = schedule(entry)
  if (!known) return { due: dayKey(now), days: 0 }
  if (current && current.due > dayKey(now)) return current
  const step = intervals.indexOf(current?.days ?? 0)
  const days = intervals[Math.min(step + 1, intervals.length - 1)]
  const due = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12)
  return { days, due: dayKey(due) }
}

// The ordinary store checks the shelf revision on write. Never put a removed
// word back into a replacement array after a private transfer.
export async function saveWord(store: Writer, entry: Word, action: 'again' | 'known' | 'delete') {
  const list = store.vocabulary
  const index = list.indexOf(entry)
  if (index < 0 || !publicCards({ books: store.books, vocabulary: [entry] }).length) {
    throw Error('This word is no longer available.')
  }
  const old = entry.review
  if (action === 'delete') list.splice(index, 1)
  else entry.review = nextReview(entry, action === 'known')
  try {
    await store.save()
  } catch (error) {
    if (action === 'delete') {
      if (store.vocabulary === list) list.splice(index, 0, entry)
    } else if (old === undefined) delete entry.review
    else entry.review = old
    throw error
  }
}
