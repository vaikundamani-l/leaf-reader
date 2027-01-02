import { useRef, useState, type KeyboardEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { duration } from '../../../src/insights/history.js'
import { activity, windows, type Period, type Report } from './readingReport'

const dayLabel = new Intl.DateTimeFormat('en', {dateStyle:'medium'})
const monthLabel = new Intl.DateTimeFormat('en', {month:'long', year:'numeric'})
const monthTick = new Intl.DateTimeFormat('en', {month:'short'})
const weekTick = new Intl.DateTimeFormat('en', {month:'short', day:'numeric'})

function labels(period: Period, key: string) {
  const date = new Date((period === 'monthly' ? key + '-01' : key) + 'T12:00:00')
  if (period === 'monthly') return { tick:monthTick.format(date), full:monthLabel.format(date) }
  if (period === 'weekly') return { tick:weekTick.format(date), full:'Week of ' + dayLabel.format(date) }
  return { tick:date.getDate(), full:dayLabel.format(date) }
}

function Bars({ report, period }: { report: Report; period: Period }) {
  const {rows, total, peak} = activity(report, period)
  const [selected, setSelected] = useState(rows.length - 1)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const data = rows.map(row => ({...row, ...labels(period, row.key)}))
  const active = data[selected]

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number
    switch (event.key) {
      case 'ArrowLeft': next = Math.max(0, index - 1); break
      case 'ArrowRight': next = Math.min(data.length - 1, index + 1); break
      case 'Home': next = 0; break
      case 'End': next = data.length - 1; break
      default: return
    }
    event.preventDefault()
    setSelected(next)
    buttons.current[next]?.focus()
  }

  return <>
    <div className="activity-total">
      <span><strong>{duration(total)}</strong> over {windows[period]}</span>
      {peak > 0 && <span>Peak {duration(peak)}</span>}
    </div>
    <div className={'activity-bars range-' + period} role="group" aria-label="Reading time by period">
      {data.map(({key, seconds, tick, full}, i) => {
        const label = full + ' · ' + duration(seconds)
        return <button key={key} ref={node => { buttons.current[i] = node }}
          aria-pressed={selected === i} tabIndex={selected === i ? 0 : -1}
          aria-label={label} title={label} onKeyDown={event => navigate(event, i)}
          onClick={() => setSelected(i)}>
          <span className="bar-track" aria-hidden="true">
            <span style={{height: seconds ? 'max(4px, ' + seconds / peak * 100 + '%)' : '0'}} />
          </span>
          <span aria-hidden="true">{tick}</span>
        </button>
      })}
    </div>
    {!total && <p className="activity-empty">No reading recorded in this period.</p>}
    <div className="activity-selection">
      <button aria-label="Previous interval" disabled={!selected}
        onClick={() => setSelected(selected - 1)}><ChevronLeft /></button>
      <span role="status" aria-atomic="true">{active.full} · <strong>{duration(active.seconds)}</strong></span>
      <button aria-label="Next interval" disabled={selected === data.length - 1}
        onClick={() => setSelected(selected + 1)}><ChevronRight /></button>
    </div>
    <details className="activity-details">
      <summary>View as table</summary>
      <table aria-label={'Reading time over ' + windows[period]}>
        <thead><tr><th scope="col">Period</th><th scope="col">Time read</th></tr></thead>
        <tbody>{data.map(row => <tr key={row.key}>
          <th scope="row">{row.full}</th><td>{duration(row.seconds)}</td>
        </tr>)}</tbody>
      </table>
    </details>
  </>
}

export function ActivityChart({ report }: { report: Report }) {
  const [period, setPeriod] = useState<Period>('daily')
  return <section className="activity" aria-label="Reading activity">
    <div className="activity-heading">
      <h2>Reading activity</h2>
      <div role="group" aria-label="Time range">
        {(Object.keys(windows) as Period[]).map(key => <button key={key} aria-pressed={period === key}
          onClick={() => setPeriod(key)}>{windows[key]}</button>)}
      </div>
    </div>
    <Bars key={period} report={report} period={period} />
  </section>
}
