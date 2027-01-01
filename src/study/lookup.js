import { langs } from '../settings/preferences.js';
import { btn, el, field } from '../shared/dom.js';
import { safe, toast } from '../shared/feedback.js';
import { uid } from '../shared/id.js';

export function cleanWordForDictionary(text) {
  if (!text) return '';
  return text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').trim();
}
export function createLookup({ router, session, store }) {
  async function translate() {
    const text = (session.selected?.text || '').trim();
    if (!text) return;
    const d = router.dialog('Translate a passage');
    d.className = 'stack';

    const preview = el('p', text);
    preview.style.fontStyle = 'italic';
    d.append(preview);

    const target = el('select');
    target.setAttribute('aria-label', 'Translate into language');
    for (const [k, v] of Object.entries(langs)) {
      const o = el('option', v);
      o.value = k;
      target.append(o);
    }
    const isTamilText = /[\u0B80-\u0BFF]/.test(text) || session.current?.language === 'ta';
    target.value = isTamilText ? 'en' : store.prefs.target || 'ta';
    field(d, 'Translate into:', target);

    const transResultBox = el('div', undefined, 'trans-box');
    transResultBox.hidden = true;
    d.append(transResultBox);

    const actionRow = el('div', undefined, 'swatches');
    const translateBtn = btn(
      'Translate now',
      safe(async () => {
        translateBtn.textContent = 'Translating…';
        translateBtn.disabled = true;
        try {
          const srcLang = isTamilText ? 'ta' : 'en';
          const tgtLang = target.value;
          const res = await fetch(
            `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 500))}&langpair=${srcLang}|${tgtLang}`
          );
          if (!res.ok) throw new Error('Translation service unavailable. Please try again.');
          const json = await res.json();
          const translated = json?.responseData?.translatedText;
          if (!translated) throw new Error('Could not translate this passage.');

          transResultBox.hidden = false;
          transResultBox.replaceChildren();
          transResultBox.append(
            el('strong', `Translation (${langs[tgtLang] || tgtLang}):`),
            el('p', translated)
          );

          const copyBtn = btn('Copy translation', async () => {
            await navigator.clipboard.writeText(translated);
            toast('Translation copied.');
          });
          const saveVocabBtn = btn('Save to vocabulary', async () => {
            store.vocabulary.push({
              id: uid(),
              word: text.slice(0, 50),
              definition: `[${langs[tgtLang]}]: ${translated}`,
              bookId: session.current?.id,
              book: session.current?.title || 'Translation',
              created: Date.now(),
            });
            await store.save();
            toast('Saved to vocabulary.');
          });
          transResultBox.append(el('div', undefined, 'swatches'));
          transResultBox.lastChild.append(copyBtn, saveVocabBtn);
          store.prefs.target = tgtLang;
          store.save();
        } catch (e) {
          transResultBox.hidden = false;
          transResultBox.replaceChildren(el('p', 'In-app translation error: ' + e.message, 'muted'));
        } finally {
          translateBtn.textContent = 'Translate now';
          translateBtn.disabled = false;
        }
      }),
      'primary'
    );

    const gTranslateBtn = btn('Open in Google Translate ↗', () => {
      store.prefs.target = target.value;
      store.save();
      window.open(
        'https://translate.google.com/?sl=auto&tl=' +
          target.value +
          '&text=' +
          encodeURIComponent(text) +
          '&op=translate',
        '_blank',
        'noopener,noreferrer'
      );
    });

    actionRow.append(translateBtn, gTranslateBtn);
    d.append(actionRow);
  }

  async function dictionary() {
    const rawWord = (session.selected?.text || '').trim();
    const word = cleanWordForDictionary(rawWord);
    const d = router.dialog('Dictionary Lookup');
    d.className = 'stack';

    if (!word || word.split(/\s+/).length > 2) {
      d.append(
        el('h3', rawWord),
        el(
          'p',
          'Dictionary lookup works best for a single word. Would you like to translate this phrase instead?'
        ),
        btn(
          'Translate passage',
          () => {
            translate();
          },
          'primary'
        )
      );
      return;
    }

    d.append(el('h3', word));
    const defContainer = el('div', undefined, 'stack');
    d.append(defContainer);

    const lookupBtn = btn(
      'Look up definition',
      safe(async () => {
        lookupBtn.textContent = 'Searching…';
        lookupBtn.disabled = true;
        try {
          const r = await fetch(
            'https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(word.toLowerCase())
          );
          if (!r.ok) {
            defContainer.replaceChildren(
              el('p', `No English definition found for "${word}".`, 'muted'),
              btn(
                'Translate word instead',
                () => {
                  translate();
                },
                'primary'
              )
            );
            return;
          }
          const data = await r.json();
          defContainer.replaceChildren();

          const entry = data[0];
          if (entry.phonetic || entry.phonetics?.length) {
            const phoneticBox = el('div', undefined, 'dict-phonetic');
            const phonText = entry.phonetic || entry.phonetics?.find(p => p.text)?.text || '';
            if (phonText) phoneticBox.append(el('span', phonText));
            const audioUrl = entry.phonetics?.find(p => p.audio)?.audio;
            if (audioUrl) {
              const playAudioBtn = btn('🔊 Listen', () => {
                const audio = new Audio(audioUrl);
                audio.play().catch(() => toast('Unable to play audio pronunciation.'));
              });
              phoneticBox.append(playAudioBtn);
            }
            defContainer.append(phoneticBox);
          }

          let primaryDefinition = '';
          if (entry.meanings?.length) {
            const list = el('div', undefined, 'dict-def-list');
            for (const m of entry.meanings.slice(0, 3)) {
              const item = el('div', undefined, 'dict-def-item');
              item.append(el('strong', m.partOfSpeech || 'definition'));
              const subList = el('ul');
              subList.style.margin = '4px 0 0 16px';
              subList.style.padding = '0';
              for (const d of (m.definitions || []).slice(0, 2)) {
                if (!primaryDefinition) primaryDefinition = d.definition;
                subList.append(el('li', d.definition));
              }
              item.append(subList);
              list.append(item);
            }
            defContainer.append(list);
          }

          defContainer.append(
            btn(
              'Save to vocabulary',
              async () => {
                store.vocabulary.push({
                  id: uid(),
                  word,
                  definition: primaryDefinition || 'Saved word',
                  bookId: session.current?.id,
                  book: session.current?.title || 'Dictionary',
                  created: Date.now(),
                });
                await store.save();
                toast('Word saved to vocabulary.');
              },
              'primary'
            )
          );
        } catch (e) {
          defContainer.replaceChildren(el('p', 'Dictionary network error: ' + e.message, 'muted'));
        } finally {
          lookupBtn.textContent = 'Look up definition';
          lookupBtn.disabled = false;
        }
      }),
      'primary'
    );

    d.append(lookupBtn);
    lookupBtn.click();
  }
  return { dictionary, translate };
}
