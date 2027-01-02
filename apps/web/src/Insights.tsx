import { useState } from 'react'
import { BookCheck, BookPlus, ChevronRight, Clock, Flame, Pencil } from 'lucide-react'
import { duration } from '../../../src/insights/history.js'
import { ActivityChart } from './ActivityChart'
import { Cover } from './Books'
import type { Report } from './readingReport'
import type { Runtime } from './runtime'
import './insights.css'

type Props = { runtime: Runtime; report: Report; editGoal: () => void }

function Goal({ today, minutes, editGoal }: { today: number; minutes: number; editGoal: () => void }) {
  const target = minutes * 60
  const fraction = Math.min(1, today / target)
  return <section className="reading-target" aria-label="Today’s progress">
    <div className="target-ring" role="progressbar" aria-label="Daily reading goal"
      aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(today, target)}
      aria-valuetext={duration(today) + ' of ' + minutes + ' min'}>
      <svg viewBox="0 0 112 112" aria-hidden="true">
        <circle cx="56" cy="56" r="50" />
        {!!fraction && <circle cx="56" cy="56" r="50" pathLength="100"
          strokeDasharray="100" strokeDashoffset={100 * (1 - fraction)} />}
      </svg>
      <strong>{Math.floor(fraction * 100)}%</strong>
    </div>
    <div>
      <h2>{today >= target ? 'Daily goal reached' : 'Today’s reading'}</h2>
      <p><strong>{duration(today)}</strong> of {minutes} min</p>
      <button onClick={editGoal}><Pencil />Edit goal</button>
    </div>
  </section>
}

function BookBreakdown({runtime, report}: Pick<Props, 'runtime' | 'report'>) {
  const [limit, setLimit] = useState(10)
  const entries = runtime.store.books
    .filter(book => report.perBook.has(book.id))
    .sort((a,b) => report.perBook.get(b.id) - report.perBook.get(a.id))
  return <section className="reading-breakdown" aria-label="All-time reading by book">
    <h2>All-time reading by book</h2>
    {!entries.length && <p>Open a book and start reading to see your time here.</p>}
    {entries.slice(0, limit).map(book => <div key={book.id} data-book-id={book.id}>
      <button className="open-tile" onClick={() => runtime.router.enterReader(book)}>
        <Cover book={book} />
        <span className="breakdown-title">
          <strong>{book.title}</strong>
          <small>{book.completed ? 'Completed' : Math.round(book.progress ?? 0) + '% read'}</small>
        </span>
        <span>{duration(report.perBook.get(book.id))}</span>
        <ChevronRight />
      </button>
    </div>)}
    {entries.length > limit && <button className="more-history" onClick={() => setLimit(limit + 10)}>Show more books</button>}
  </section>
}

export function Insights({runtime, report, editGoal}: Props) {
  const { books, prefs } = runtime.store
  const { today, total, streak } = report
  return <section className="insights" aria-label="Reading insights">
    <h1>Reading insights</h1>
    <div className="reading-summary">
      <Goal today={today} minutes={prefs.goal} editGoal={editGoal} />
      <dl className="reading-numbers">
        <div><dt><Clock />Time read</dt><dd>{duration(total)}</dd></div>
        <div><dt><Flame />Current streak</dt><dd>{streak} {streak === 1 ? 'day' : 'days'}</dd></div>
        <div><dt><BookPlus />Imported books</dt><dd>{books.filter(book => !book.demo).length}</dd></div>
        <div><dt><BookCheck />Completed</dt><dd>{books.filter(book => book.completed).length}</dd></div>
      </dl>
    </div>
    <p className="streak-tip">Read for at least one minute each day to keep your streak.</p>
    <ActivityChart report={report} />
    <BookBreakdown runtime={runtime} report={report} />
  </section>
}
