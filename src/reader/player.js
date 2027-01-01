import { $, btn, el, icon, selectControl } from '../shared/dom.js';
import { safe } from '../shared/feedback.js';

function stamp(seconds) {
  const time = Math.floor(seconds || 0);
  const hours = Math.floor(time / 3600);
  const pad = n => String(n).padStart(2, '0');
  return (hours ? hours + ':' : '') + pad(Math.floor(time / 60) % 60) + ':' + pad(time % 60);
}

export function createPlayer({ book, clock, store, active }) {
  const audio = el('audio');
  const player = el('div', undefined, 'audio-player');
  const card = el('div', undefined, 'audio-card');
  const range = el('input');
  range.type = 'range';
  range.min = 0;
  range.step = 0.1;
  range.value = 0;
  range.setAttribute('aria-label', 'Playback position');
  const elapsed = el('span', '00:00');
  const duration = el('span', '00:00');
  const status = el('p', 'Loading audio…', 'muted');
  status.setAttribute('role', 'status');
  const play = btn('Play', safe(() => audio.paused ? audio.play() : audio.pause()), 'primary play-toggle');
  const jump = seconds => {
    if (Number.isFinite(audio.duration)) audio.currentTime = Math.max(0, Math.min(audio.duration, audio.currentTime + seconds));
  };
  const speeds = [.5, .75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  const speed = selectControl('Playback speed', speeds.map(n => [n, n + '×']),
    speeds.includes(book.rate) ? book.rate : 1, value => {
      audio.playbackRate = book.rate = Number(value);
      store.save();
    });
  const timer = btn('Sleep timer', () => $('#timer').click());
  timer.id = 'audio-timer';
  let url, lastSave = 0, ready = false;

  function remember() {
    if (!ready || !Number.isFinite(audio.duration) || !audio.duration) return;
    lastSave = Date.now();
    book.elapsed = audio.currentTime;
    book.progress = Math.min(100, 100 * book.elapsed / audio.duration);
    book.chapter = stamp(book.elapsed) + ' of ' + stamp(audio.duration);
    store.save();
  }
  function sync() {
    if (!ready || !active()) return;
    range.value = audio.currentTime;
    elapsed.textContent = stamp(audio.currentTime);
    $('#reader-progress').value = audio.currentTime / audio.duration * 100;
    range.setAttribute('aria-valuetext', elapsed.textContent + ' of ' + duration.textContent);
    if (Date.now() - lastSave >= 10000) {
      if (!audio.paused) clock.noteActivity();
      remember();
    }
  }
  function playback() {
    if (!active()) return;
    play.textContent = audio.paused ? 'Play' : 'Pause';
    player.classList.toggle('playing', !audio.paused);
    if (audio.paused) remember();
    else clock.noteActivity();
    clock.syncReading();
  }
  function start(bytes) {
    const art = el('div', undefined, 'audio-art');
    art.append(icon('book'), el('small', book.format.toUpperCase() + '  /  AUDIOBOOK'));
    const times = el('div', undefined, 'play-times');
    times.append(elapsed, duration);
    const buttons = el('div', undefined, 'play-controls');
    buttons.append(btn('−15 s', () => jump(-15)), play, btn('+15 s', () => jump(15)));
    const settings = el('div', undefined, 'play-controls');
    settings.append(speed, timer);
    card.append(art, el('h2', book.title), status, range, times, buttons, settings, audio);
    player.append(card);
    $('#viewer').append(player);
    range.disabled = play.disabled = true;
    range.oninput = () => { audio.currentTime = Number(range.value); };
    range.onchange = remember;
    audio.onloadedmetadata = () => {
      if (!active() || !Number.isFinite(audio.duration) || !audio.duration) return;
      ready = true;
      book.opened = Date.now();
      status.textContent = 'Audiobook · ' + book.format.toUpperCase();
      duration.textContent = stamp(audio.duration);
      range.max = audio.duration;
      range.disabled = play.disabled = false;
      audio.playbackRate = Number(speed.value);
      if (book.elapsed > 0 && book.elapsed < audio.duration - .5) audio.currentTime = book.elapsed;
      sync();
    };
    audio.onerror = () => {
      if (!active()) return;
      status.textContent = 'Cannot play this audio. Check the file, codec and copy protection.';
      range.disabled = play.disabled = true;
    };
    audio.onplay = audio.onpause = audio.onended = playback;
    audio.ontimeupdate = sync;
    audio.onseeked = remember;
    audio.preload = 'metadata';
    url = URL.createObjectURL(new Blob([bytes], { type: book.format === 'mp3' ? 'audio/mpeg' : 'audio/mp4' }));
    audio.src = url;
    window.addEventListener('pagehide', remember);
  }
  function key(event) {
    if (![' ', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === ' ') play.click();
    else jump(event.key === 'ArrowLeft' ? -15 : 15);
  }
  function destroy() {
    window.removeEventListener('pagehide', remember);
    remember();
    ready = false;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    URL.revokeObjectURL(url);
  }
  return { start, destroy, key, pause: () => audio.pause(), get reading() { return !audio.paused; } };
}
