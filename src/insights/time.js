import { dayKey } from './history.js';
import { uid } from '../shared/id.js';

export const idleLimitMs = 120000;

// Cap idle time before dividing an interval into local calendar days.
export function recordReading(sessions, bookId, start, now, activity) {
  const end = Math.min(now, activity + idleLimitMs);
  if (end <= start) return false;
  while (start < end) {
    const date = new Date(start);
    const day = dayKey(date);
    const next = Math.min(end, date.setHours(24, 0, 0, 0));
    let record = sessions.find(s => s.day === day && s.bookId === bookId);
    if (!record) {
      record = { id: uid(), day, bookId, seconds: 0 };
      sessions.push(record);
    }
    record.seconds += (next - start) / 1000;
    start = next;
  }
  return true;
}
