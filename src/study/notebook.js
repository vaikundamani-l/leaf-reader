import { searchFor } from '../library/filters.js';
import { $, btn, download, el, selectControl } from '../shared/dom.js';
import { safe } from '../shared/feedback.js';
import { markdown } from './markdown.js';

export function createNotebook({ app, render, router, store }) {
  function studyCards(items) {
    const deck = [...items];
    const d = router.dialog('Vocabulary practice');
    d.className = 'stack study';
    let position = 0;
    function show() {
      const item = deck[position];
      if (!item) {
        d.replaceChildren(
          el('h3', 'Practice complete'),
          el('p', items.length + ' words reviewed.'),
          btn('Done', () => $('#dialog').close(), 'primary')
        );
        return;
      }
      const reveal = btn(
        'Show meaning',
        () => {
          const again = btn('Review again', () => {
            deck.push(item);
            position++;
            show();
          });
          reveal.replaceWith(
            el('p', item.definition, 'definition'),
            again,
            btn(
              'Got it',
              () => {
                position++;
                show();
              },
              'primary'
            )
          );
          again.focus();
        },
        'primary'
      );
      const progress = el('p', deck.length - position + ' left · ' + (item.book || 'Vocabulary'), 'muted');
      progress.setAttribute('role', 'status');
      d.replaceChildren(progress, el('h2', item.word), reveal);
      reveal.focus();
    }
    show();
  }

  function savedPage(c) {
    const isV = app.view === 'vocabulary';
    const items = isV ? store.vocabulary : store.annotations;
    c.append(
      el('h1', isV ? 'Words worth keeping.' : 'Your thoughts, between the lines.'),
      el('p', isV ? 'Review saved words and translations.' : 'Highlights, notes and bookmarks.', 'subtitle')
    );
    if (!items.length) {
      c.append(
        el(
          'div',
          isV
            ? 'Select a word while reading, then choose Dictionary or Translate.'
            : 'Select a passage to highlight it or add a note.',
          'empty'
        )
      );
      return;
    }
    const titles = new Map(store.books.map(b => [b.id, b.title]));
    const titleFor = a => (isV ? a.book || 'Book' : titles.get(a.bookId) || 'Book');
    const sourceFor = a => (isV ? titleFor(a) : a.bookId);
    const sources = new Map(items.map(a => [sourceFor(a), titleFor(a)]));
    const controls = el('div', undefined, 'saved-tools');
    const search = el('input');
    search.type = 'search';
    search.placeholder = isV ? 'Search words and meanings' : 'Search saved passages';
    search.setAttribute('aria-label', search.placeholder);
    search.oninput = draw;
    const source = selectControl('Source book', [['', 'All books'], ...sources], '', draw);
    const type = selectControl(
      'Type',
      [
        ['', 'All types'],
        ['note', 'Notes'],
        ['highlight', 'Highlights'],
        ['bookmark', 'Bookmarks'],
      ],
      '',
      draw
    );
    controls.append(search, source);
    if (!isV) controls.append(type);
    const results = el('div', undefined, 'saved-results');
    const actions = el('div', undefined, 'saved-actions');
    const count = el('span', undefined, 'muted');
    count.setAttribute('role', 'status');
    c.append(controls, actions, results);

    function draw() {
      const matches = searchFor(search.value);
      const visible = items
        .filter(
          a =>
            (!source.value || sourceFor(a) === source.value) &&
            (!type.value || (type.value === 'note' ? a.note || a.type === 'note' : a.type === type.value)) &&
            matches([titleFor(a), a.word, a.text, a.note, a.definition])
        )
        .sort((a, b) => (b.created || 0) - (a.created || 0));
      count.textContent = visible.length + ' of ' + items.length;
      actions.replaceChildren(count);
      results.replaceChildren();
      if (!visible.length) {
        results.append(el('p', 'No matches. Try a different book or search phrase.', 'empty'));
        return;
      }
      if (isV) actions.append(btn('Practice', () => studyCards(visible), 'primary'));
      actions.append(
        btn('Export', () => {
          const d = router.dialog('Export ' + visible.length + (isV ? ' words' : ' entries'));
          d.className = 'stack';
          const name = 'leaf-' + app.view;
          d.append(
            el('p', 'Only the current results will be exported.'),
            btn('Markdown (.md)', () =>
              download(markdown(visible, titleFor, isV), name + '.md', 'text/markdown;charset=utf-8')
            ),
            btn('JSON (.json)', () => download(JSON.stringify(visible, null, 2), name + '.json'))
          );
        })
      );
      for (const a of visible) {
        const card = el('article', undefined, 'card saved-entry');
        card.append(
          el('small', titleFor(a)),
          el('h3', isV ? a.word : (a.type || 'annotation').toUpperCase()),
          el('p', isV ? a.definition : a.text)
        );
        if (a.note) card.append(el('p', a.note, 'reflection'));
        if (!isV) {
          card.append(
            btn('Go to passage', () => {
              const b = store.books.find(b => b.id === a.bookId);
              if (b) return router.enterReader(b, a.cfi);
            }),
            btn('Edit note', () => {
              router.promptDialog('Edit note', 'Note', a.note || '', note => {
                a.note = note;
                store.save();
                draw();
              });
            })
          );
          if (a.type !== 'bookmark') {
            const colors = el('div', undefined, 'swatches');
            for (const color of ['#e2c86b', '#87bf83', '#7daed8', '#e49ab8', '#b49bd5', '#eab078']) {
              const swatch = btn('●', () => {
                a.color = color;
                store.save();
                draw();
              });
              swatch.style.color = color;
              swatch.setAttribute('aria-label', 'Highlight color ' + color);
              swatch.setAttribute('aria-pressed', String(a.color === color));
              colors.append(swatch);
            }
            const chooser = el('details');
            chooser.append(el('summary', 'Highlight color'), colors);
            card.append(chooser);
          }
        }
        card.append(
          btn(
            'Delete',
            safe(async () => {
              if (!confirm('Delete this ' + (isV ? 'word' : 'item') + '?')) return;
              items.splice(items.indexOf(a), 1);
              await store.save();
              if (!items.length) return render();
              if (!items.some(item => sourceFor(item) === sourceFor(a))) {
                for (const option of [...source.options]) if (option.value === sourceFor(a)) option.remove();
              }
              draw();
            }),
            'delete-entry'
          )
        );
        results.append(card);
      }
    }
    draw();
  }
  return { savedPage };
}
