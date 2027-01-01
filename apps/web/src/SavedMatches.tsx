import { useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { searchFor } from '../../../src/library/filters.js'
import type { Book, Runtime } from './runtime'

type Match = {
  id: string
  source: string
  excerpt: string
  label: string
  open?: () => void
}

export function savedMatches(runtime: Runtime, books: Book[], query: string) {
  if (!query.trim()) return []
  // Match only records belonging to books still on the visible, ordinary shelf.
  // No private session data or separate persistent index is used.
  const scope = new Map(books.map(book => [book.id, book]))
  const matches = searchFor(query)
  const hits: Match[] = []
  for (const item of runtime.store.annotations) {
    const book = scope.get(item.bookId)
    if (!book || !matches([item.text, item.note])) continue
    hits.push({
      id: 'annotation-' + item.id, label: item.type || 'Passage', source: book.title,
      excerpt: [item.note, item.text].filter(Boolean).join(' · '),
      open: () => { void runtime.router.enterReader(book, item.cfi) },
    })
  }
  for (const word of runtime.store.vocabulary) {
    const book = word.bookId ? scope.get(word.bookId) : books.find(b => b.title === word.book)
    if (!book || !matches([word.word, word.definition])) continue
    hits.push({
      id: 'word-' + word.id, label: 'Vocabulary', source: book.title,
      excerpt: word.word + ' — ' + word.definition,
    })
  }
  return hits
}

export function SavedMatches({ hits }: { hits: Match[] }) {
  const [limit, setLimit] = useState(4)
  return <section className="matches" aria-label="Matching passages and words">
    <h3>Saved passages and words · {hits.length}</h3>
    {hits.slice(0, limit).map(hit => {
      const details = <span><small>{hit.label} · {hit.source}</small><span>{hit.excerpt}</span></span>
      return hit.open
        ? <button key={hit.id} onClick={hit.open}>{details}<ArrowUpRight /></button>
        : <div key={hit.id}>{details}</div>
    })}
    {hits.length > limit && <button onClick={() => setLimit(limit + 10)}>Show more matches</button>}
  </section>
}
