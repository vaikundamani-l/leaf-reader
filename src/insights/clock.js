import { idleLimitMs, recordReading } from './time.js';
import { $ } from '../shared/dom.js';

export function createClock({ isSpeaking, onVisible, session, store }) {
  let activity = Date.now();
  function noteActivity() {
    const now = Date.now();
    if (now - activity > idleLimitMs) flushReading(now);
    activity = now;
  }

  // Charge only elapsed foreground reading time. Flush short sessions on close,
  // backgrounding and dialogs, and split any tick that crosses local midnight.
  let lastReadingTick = 0;
  function flushReading(now = Date.now()) {
    if (!lastReadingTick || !session.current) return;

    if (recordReading(store.sessions, session.current.id, lastReadingTick, now, activity)) store.save();
    lastReadingTick = now;
  }
  function pauseReading() {
    flushReading();
    lastReadingTick = 0;
  }

  function syncReading() {
    flushReading();
    lastReadingTick =
      session.current &&
      (session.rendition || session.media?.reading) &&
      !session.firstDisplay &&
      !document.hidden &&
      (!$('#dialog').open || ($('#dialog-body').classList.contains('tts-panel') && isSpeaking()))
        ? Date.now()
        : 0;
  }
  document.addEventListener('visibilitychange', () => {
    syncReading();
    if (!document.hidden) {
      onVisible();
    }
  });
  window.addEventListener('pagehide', pauseReading);
  window.addEventListener('pageshow', () => syncReading());
  $('#dialog').addEventListener('close', syncReading);
  setInterval(syncReading, 15000);
  return { noteActivity, syncReading, pauseReading };
}
