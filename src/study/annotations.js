import { $, btn, el } from '../shared/dom.js';
import { toast } from '../shared/feedback.js';
import { uid } from '../shared/id.js';

export function createAnnotations({ router, session, store }) {
  function paint(a) {
    try {
      session.rendition?.annotations.highlight(a.cfi, {}, () => toast(a.note || a.text), 'leaf-highlight', {
        fill: a.color || '#e2c86b',
        'fill-opacity': '.35',
      });
    } catch {}
  }

  async function addAnnotation(type) {
    if (!session.current) return;
    const cfi = type === 'bookmark' ? session.selected?.cfi || session.current.cfi : session.selected?.cfi;
    if (!cfi) return;

    if (type === 'note') {
      const textPassage = session.selected?.text || '';
      const d = router.dialog('Add note');
      d.className = 'stack';
      if (textPassage) {
        const q = el('blockquote', textPassage);
        q.style.fontStyle = 'italic';
        q.style.borderLeft = '3px solid var(--accent)';
        q.style.paddingLeft = '12px';
        q.style.margin = '0 0 12px';
        d.append(q);
      }
      const form = el('form');
      form.className = 'stack';
      form.append(el('label', 'Your reflection on this passage:'));
      const ta = el('textarea');
      ta.placeholder = 'Type your note here…';
      ta.required = true;
      form.append(ta);

      let chosenColor = '#e2c86b';
      const swatches = el('div', undefined, 'swatches');
      for (const color of ['#e2c86b', '#87bf83', '#7daed8', '#e49ab8', '#b49bd5', '#eab078']) {
        const b = btn('●', () => {
          chosenColor = color;
          swatches.querySelectorAll('button').forEach(x => (x.style.transform = ''));
          b.style.transform = 'scale(1.25)';
        });
        b.type = 'button';
        b.style.color = color;
        b.setAttribute('aria-label', 'Highlight color ' + color);
        swatches.append(b);
      }
      form.append(el('label', 'Highlight color:'), swatches);

      form.onsubmit = async e => {
        e.preventDefault();
        const note = ta.value.trim();
        const a = {
          id: uid(),
          bookId: session.current.id,
          cfi,
          text: textPassage || 'Note at ' + Math.round(session.current.progress || 0) + '%',
          type: 'note',
          note,
          created: Date.now(),
          color: chosenColor,
        };
        store.annotations.push(a);
        paint(a);
        await store.save();
        $('#selection').hidden = true;
        $('#dialog')?.close();
        toast('Note saved');
      };
      const saveNote = btn('Save note', undefined, 'primary');
      saveNote.type = 'submit';
      form.append(saveNote);
      d.append(form);
      setTimeout(() => ta.focus(), 50);
      return;
    }

    if (
      type === 'bookmark' &&
      store.annotations.some(a => a.type === 'bookmark' && a.bookId === session.current.id && a.cfi === cfi)
    ) {
      toast('This location is already bookmarked.');
      return;
    }

    const a = {
      id: uid(),
      bookId: session.current.id,
      cfi,
      text: session.selected?.text || 'Bookmark at ' + Math.round(session.current.progress || 0) + '%',
      type,
      note: '',
      created: Date.now(),
      color: '#e2c86b',
    };
    store.annotations.push(a);
    if (type !== 'bookmark') paint(a);
    else updateBookmark();
    await store.save();
    $('#selection').hidden = true;
    toast(type === 'bookmark' ? 'Bookmark saved' : 'Passage saved');
  }

  function updateBookmark() {
    const marked = store.annotations.some(
      a => a.type === 'bookmark' && a.bookId === session.current?.id && a.cfi === session.current?.cfi
    );
    $('#bookmark').classList.toggle('marked', marked);
    $('#bookmark').title = marked ? 'Page bookmarked' : 'Bookmark this page';
  }
  const bookmarkBtn = $('#bookmark');
  if (bookmarkBtn) bookmarkBtn.onclick = () => addAnnotation('bookmark');
  return { paint, updateBookmark, addAnnotation };
}
