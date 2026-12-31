import { $, btn, el, field } from '../shared/dom.js';
import { toast } from '../shared/feedback.js';

export function splitTextToChunks(text) {
  if (!text) return [];
  const raw = text
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const matched = raw.match(/[^.!?\n]+[.!?\n]*/g);
  return matched ? matched.map(s => s.trim()).filter(Boolean) : [raw];
}
export function createSpeech({ clock, router, session, tools }) {
  const ttsState = {
    playing: false,
    paused: false,
    chunks: [],
    chunkIndex: 0,
    voice: null,
    rate: 1,
    activeUtterance: null,
  };

  function getTTSVoices() {
    if (!('speechSynthesis' in window)) return [];
    return window.speechSynthesis.getVoices() || [];
  }

  function stopTTS() {
    ttsState.playing = false;
    ttsState.paused = false;
    ttsState.chunks = [];
    ttsState.chunkIndex = 0;
    ttsState.activeUtterance = null;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  function playNextTTSChunk(onUpdate) {
    if (!ttsState.playing || ttsState.paused) return;
    if (ttsState.chunkIndex >= ttsState.chunks.length) {
      stopTTS();
      onUpdate?.('Completed reading.');
      toast('Finished reading aloud.');
      return;
    }

    const sentence = ttsState.chunks[ttsState.chunkIndex];
    onUpdate?.(sentence, ttsState.chunkIndex, ttsState.chunks.length);

    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(sentence);
    ttsState.activeUtterance = u;
    if (ttsState.voice) u.voice = ttsState.voice;
    u.rate = ttsState.rate || 1;

    u.onstart = () => {
      if (ttsState.activeUtterance === u) clock.noteActivity();
    };
    u.onend = () => {
      if (ttsState.activeUtterance !== u) return;
      if (!ttsState.playing || ttsState.paused) return;
      ttsState.chunkIndex++;
      playNextTTSChunk(onUpdate);
    };

    u.onerror = e => {
      if (ttsState.activeUtterance !== u) return;
      if (e.error === 'canceled' || e.error === 'interrupted') return;
      ttsState.chunkIndex++;
      playNextTTSChunk(onUpdate);
    };

    window.speechSynthesis.speak(u);
  }

  function openTTSDialog(initialText) {
    if (!('speechSynthesis' in window)) {
      toast('Text-to-Speech is not supported in this browser.');
      return;
    }

    const textToRead = initialText || getReaderVisibleText();
    if (!textToRead) {
      toast('No text available to read on this page.');
      return;
    }

    stopTTS();
    ttsState.chunks = splitTextToChunks(textToRead);
    ttsState.chunkIndex = 0;
    ttsState.playing = true;
    ttsState.paused = false;

    const d = router.dialog('Listen / Read aloud');
    d.className = 'tts-panel';

    const preview = el('div', ttsState.chunks[0] || 'Preparing audio…', 'tts-preview');
    const statusLine = el('p', `Sentence 1 of ${ttsState.chunks.length}`, 'muted');
    statusLine.style.fontSize = '12px';
    statusLine.style.textAlign = 'center';

    const controls = el('div', undefined, 'tts-controls');
    const prevBtn = btn('⏮', () => {
      if (ttsState.chunkIndex > 0) {
        ttsState.chunkIndex--;
        playNextTTSChunk(updateUI);
      }
    });
    prevBtn.setAttribute('aria-label', 'Previous sentence');

    const playPauseBtn = btn(
      '⏸ Pause',
      () => {
        if (ttsState.paused) {
          ttsState.paused = false;
          ttsState.playing = true;
          playPauseBtn.textContent = '⏸ Pause';
          window.speechSynthesis.resume();
          if (!window.speechSynthesis.speaking) playNextTTSChunk(updateUI);
        } else {
          ttsState.paused = true;
          playPauseBtn.textContent = '▶ Play';
          window.speechSynthesis.pause();
        }
        clock.syncReading();
      },
      'primary'
    );

    const nextBtn = btn('⏭', () => {
      if (ttsState.chunkIndex < ttsState.chunks.length - 1) {
        ttsState.chunkIndex++;
        playNextTTSChunk(updateUI);
      }
    });
    nextBtn.setAttribute('aria-label', 'Next sentence');

    const stopBtn = btn('⏹ Stop', () => {
      stopTTS();
      $('#dialog')?.close();
    });
    stopBtn.setAttribute('aria-label', 'Stop reading');

    controls.append(prevBtn, playPauseBtn, nextBtn, stopBtn);

    // Voice selector
    const voices = getTTSVoices();
    const voiceSelect = el('select');
    voiceSelect.setAttribute('aria-label', 'Reading voice');
    const isTamil = session.current?.language === 'ta' || /[\u0B80-\u0BFF]/.test(textToRead);

    let defaultVoice = null;
    voices.forEach(v => {
      const opt = el('option', `${v.name} (${v.lang})`);
      opt.value = v.name;
      voiceSelect.append(opt);
      if (!defaultVoice) {
        if (isTamil && v.lang.startsWith('ta')) defaultVoice = v;
        else if (!isTamil && v.lang.startsWith('en')) defaultVoice = v;
      }
    });

    if (defaultVoice) {
      voiceSelect.value = defaultVoice.name;
      ttsState.voice = defaultVoice;
    } else if (voices[0]) {
      ttsState.voice = voices[0];
    }

    voiceSelect.onchange = () => {
      ttsState.voice = voices.find(v => v.name === voiceSelect.value) || null;
      if (ttsState.playing && !ttsState.paused) playNextTTSChunk(updateUI);
    };

    const speedSelect = el('select');
    speedSelect.setAttribute('aria-label', 'Reading speed');
    for (const [val, label] of [
      [0.75, '0.75x (Slow)'],
      [1, '1.0x (Normal)'],
      [1.25, '1.25x'],
      [1.5, '1.5x (Fast)'],
      [2, '2.0x'],
    ]) {
      const opt = el('option', label);
      opt.value = String(val);
      speedSelect.append(opt);
    }
    speedSelect.value = String(ttsState.rate || 1);
    speedSelect.onchange = () => {
      ttsState.rate = parseFloat(speedSelect.value) || 1;
      if (ttsState.playing && !ttsState.paused) playNextTTSChunk(updateUI);
    };

    const settingsRow = el('div', undefined, 'stack');
    field(settingsRow, 'Voice:', voiceSelect);
    field(settingsRow, 'Speed:', speedSelect);

    const timer = el('details');
    timer.append(el('summary', 'Sleep timer'), tools.timerControl());
    d.append(preview, statusLine, controls, settingsRow, timer);
    tools.updateTimer();
    clock.syncReading();

    function updateUI(sentence, idx, total) {
      preview.textContent = sentence || '';
      if (idx !== undefined && total !== undefined) {
        statusLine.textContent = `Sentence ${idx + 1} of ${total}`;
      }
    }

    playNextTTSChunk(updateUI);
  }

  function getReaderVisibleText() {
    try {
      const contents = session.rendition?.getContents();
      if (contents && contents[0]?.document?.body) {
        const text = contents[0].document.body.innerText || contents[0].document.body.textContent;
        if (text?.trim()) return text.trim();
      }
    } catch {}
    return '';
  }

  const ttsTopBtn = $('#tts');
  if (ttsTopBtn) ttsTopBtn.onclick = () => openTTSDialog(session.selected?.text || null);
  return {
    openTTSDialog,
    stopTTS,
    get playing() {
      return ttsState.playing && !ttsState.paused;
    },
  };
}
