import { useState } from 'react'
import {
  ArrowRight, BookOpen, ChevronLeft, ChevronRight, Ellipsis, Headphones, Heart, Sparkles,
} from 'lucide-react'
import { audioFormat, formatLabel } from '../../../src/shared/media.js'
import { useCollectionDialog } from './CollectionDialog'
import { change, type Book, type Runtime } from './runtime'

const jackets = ['demo-garden', 'demo-walden', 'demo-pride', 'demo-alice', 'demo-room', 'demo-siddhartha']
const palette = ['#37554d', '#aa573b', '#35506d', '#88444d', '#535c35', '#684768', '#524934']
const illustration = "url('assets/images/jackets.webp')"
const progress = (book: Book) => Math.round(book.completed ? 100 : book.progress ?? 0)

export function Cover({ book }: { book: Book }) {
  const index = book.demo ? jackets.indexOf(book.id) : -1
  if (index >= 0) return <span aria-hidden="true" className="jacket illustrated" style={{
    backgroundImage: illustration,
    backgroundPosition: (index % 3) * 50 + '% ' + Math.floor(index / 3) * 100 + '%',
  }} />
  if (book.cover && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(book.cover)) {
    return <span className="jacket"><img loading="lazy" src={book.cover} alt="" /></span>
  }
  const color = [...book.id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % palette.length
  return <span aria-hidden="true" className="jacket letterpress" style={{ backgroundColor: palette[color] }}>
    <span>{formatLabel(book)}</span>
    <strong>{book.title}</strong>
    {audioFormat(book.format) ? <Headphones /> : <BookOpen />}
  </span>
}

export function Featured({ runtime }: { runtime: Runtime }) {
  const [chosen, setChosen] = useState<string>()
  const queue = runtime.store.books.filter(b => !b.completed)
  queue.sort((a, b) => (b.opened || 0) - (a.opened || 0) || Number(!!b.later) - Number(!!a.later))
  const index = Math.max(0, queue.findIndex(b => b.id === chosen))
  const current = queue[index]
  if (!current) return null
  const audio = audioFormat(current.format)
  const advance = (delta: number) => setChosen(queue[(index + delta + queue.length) % queue.length].id)
  const badge = current.opened ? (audio ? 'Continue listening' : 'Continue reading') :
    current.later ? 'Read later' : 'From your shelf'
  return <section className="spotlight" aria-label="Featured books"
    style={{ backgroundImage: "linear-gradient(90deg, #062e26b8 4%, #082d26ad 52%, transparent 91%), url('assets/images/lake.webp')" }}>
    <Cover book={current} />
    <div className="spot-copy" aria-live="polite">
      <span className="kicker">{audio ? <Headphones /> : current.opened ? <BookOpen /> : <Sparkles />}{badge}</span>
      <h2>{current.title}</h2>
      <p>{current.author}</p>
      {current.opened && <div className="percent">
        <progress max="100" value={progress(current)} aria-label="Progress" />
        {progress(current)}%
      </div>}
      <button onClick={() => runtime.router.enterReader(current)} className="resume">
        {current.opened ? 'Resume' : 'Start'} {audio ? 'listening' : 'reading'} <ArrowRight />
      </button>
    </div>
    {queue.length > 1 && <div className="cycle">
      <button aria-label="Previous featured book" onClick={() => advance(-1)}><ChevronLeft /></button>
      <button aria-label="Next featured book" onClick={() => advance(1)}><ChevronRight /></button>
    </div>}
  </section>
}

export function BookTile({ runtime, book }: {runtime: Runtime; book: Book}) {
  const edit = useCollectionDialog()
  return <article className="tile" data-book-id={book.id}>
    <button className="open-tile" aria-label={'Open ' + book.title} onClick={() => runtime.router.enterReader(book)}>
      <Cover book={book} />
      <span className="byline">
        <strong title={book.title}>{book.title}</strong>
        <span>{book.author}</span>
      </span>
    </button>
    <div className="tile-actions">
      <span>{formatLabel(book)}{book.completed ? ' · Done' : book.opened ? ' · ' + progress(book) + '%' : ''}</span>
      <button aria-pressed={!!book.favorite} aria-label={(book.favorite ? 'Unfavorite ' : 'Favorite ') + book.title}
        onClick={() => change(runtime, book, 'favorite', !book.favorite)}>
        <Heart fill={book.favorite ? 'currentColor' : 'none'} />
      </button>
      <button aria-label={'Options for ' + book.title} onClick={() => runtime.bookMenu(book, entry => edit({book: entry}))}><Ellipsis /></button>
    </div>
  </article>
}
