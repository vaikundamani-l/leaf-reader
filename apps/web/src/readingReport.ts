import { periods, readingHistory } from '../../../src/insights/history.js'
import type { Runtime } from './runtime'

type Store = Runtime['store']
export const windows = { daily: '14 days', weekly: '8 weeks', monthly: '6 months' }
export type Period = keyof typeof windows

export function readingReport(store: Pick<Store, 'omitted' | 'sessions'>, day: string) {
  // The vault moves sessions off the ordinary shelf. Also ignore stale rows
  // for omitted IDs without dropping history from ordinary, removed books.
  const omitted = new Set(store.omitted)
  const sessions = omitted.size ? store.sessions.filter(row => !omitted.has(row.bookId)) : store.sessions
  const now = new Date(day + 'T12:00:00')
  return { day, now, ...readingHistory(sessions, now) }
}

export type Report = ReturnType<typeof readingReport>

export function activity(report: Report, period: Period) {
  const rows = periods(report.days, period, report.now)
    .map(([key, seconds]: [string, number]) => ({ key, seconds }))
  const total = rows.reduce((sum, row) => sum + row.seconds, 0)
  const peak = Math.max(...rows.map(row => row.seconds))
  return { rows, total, peak }
}

export const goalRange = { min: 1, max: 240 }

export async function saveGoal(store: Pick<Store, 'prefs' | 'save'>, minutes: number) {
  if (!Number.isInteger(minutes) || minutes < goalRange.min || minutes > goalRange.max) {
    throw RangeError('Enter a whole number from 1 to 240.')
  }
  const prefs = store.prefs
  const previous = prefs.goal
  if (previous === minutes) return
  prefs.goal = minutes
  try {
    await store.save()
  } catch (error) {
    if (prefs.goal === minutes) prefs.goal = previous
    throw error
  }
}
