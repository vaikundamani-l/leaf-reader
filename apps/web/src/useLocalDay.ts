import { useEffect, useState } from 'react'
import { dayKey } from '../../../src/insights/history.js'

// The shelf, reports and vocabulary all roll over at the same local midnight.
// Recalculate after sleep, timezone changes or a return from the back/forward cache.
export function useLocalDay() {
  const [day, setDay] = useState(() => dayKey())
  useEffect(() => {
    let timer: number
    function refresh() {
      window.clearTimeout(timer)
      const now = new Date()
      setDay(dayKey(now))
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      timer = window.setTimeout(refresh, midnight.getTime() - now.getTime() + 100)
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [])
  return day
}
