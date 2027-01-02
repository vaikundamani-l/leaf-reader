import { $, btn, el } from '../shared/dom.js';
import { toast } from '../shared/feedback.js';

export function createTools({ router, stopSpeech }) {
  const moreTools = $('#reader-more');
  function expandTools(expanded) {
    moreTools.setAttribute('aria-expanded', String(expanded));
  }
  moreTools.onclick = event => {
    const open = moreTools.getAttribute('aria-expanded') !== 'true';
    expandTools(open);
    if (open && !event.detail) $('#search-book').focus();
  };
  // Establish a visible focus return target before a tool opens a dialog.
  $('#reader-extras').addEventListener('click', event => {
    if (event.target.closest('button') && moreTools.getAttribute('aria-expanded') === 'true') {
      moreTools.focus({ preventScroll: true });
    }
  }, true);
  document.addEventListener('focusin', event => {
    if (!event.target.closest('#reader-more, #reader-extras')) expandTools(false);
  });
  document.addEventListener('click', event => {
    if (!moreTools.contains(event.target)) expandTools(false);
  });

  let sleepDeadline = 0;
  let sleepTick;
  function updateTimer() {
    const seconds = Math.ceil((sleepDeadline - Date.now()) / 1000);
    if (sleepDeadline && seconds <= 0) {
      setTimer(0);
      stopSpeech();
      if ($('#dialog').open && $('#dialog-body').classList.contains('tts-panel')) $('#dialog').close();
      toast('Sleep timer finished.');
      return;
    }
    const label = sleepDeadline
      ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
      : 'Timer';
    $('#timer').textContent = label;
    const audioTimer = $('#audio-timer');
    if (audioTimer) audioTimer.textContent = sleepDeadline ? 'Sleep · ' + label : 'Sleep timer';
    $('#timer').setAttribute('aria-label', sleepDeadline ? 'Sleep timer · ' + label : 'Sleep timer');
    moreTools.classList.toggle('timed', !!sleepDeadline);
    const status = $('#timer-status');
    if (status) status.textContent = sleepDeadline ? 'Time left · ' + label : 'Timer off';
  }

  function setTimer(minutes) {
    clearInterval(sleepTick);
    sleepDeadline = minutes ? Date.now() + minutes * 60000 : 0;
    if (minutes) sleepTick = setInterval(updateTimer, 1000);
    updateTimer();
  }

  function timerControl() {
    const group = el('div', undefined, 'timer-group');
    const status = el('span', undefined, 'muted');
    status.id = 'timer-status';
    const options = el('div', undefined, 'swatches');
    for (const minutes of [5, 15, 30, 60, 0]) {
      options.append(btn(minutes ? minutes + ' min' : 'Off', () => setTimer(minutes)));
    }
    group.append(status, options);
    return group;
  }
  $('#timer').onclick = () => {
    const d = router.dialog('Sleep timer');
    d.className = '';
    d.append(
      el('p', $('#audio-timer') ? 'Playback pauses when the timer ends. Your place is saved.'
        : 'At the end of the countdown, read aloud stops and your book stays open.'),
      timerControl()
    );
    updateTimer();
  };
  return {
    setTimer,
    updateTimer,
    expandTools,
    timerControl,
    get active() {
      return Boolean(sleepDeadline);
    },
  };
}
