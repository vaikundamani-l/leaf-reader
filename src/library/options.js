import { loadZip } from '../shared/formats.js';
import { collectionGroups } from './collections.js';
import { $, btn, el, field, selectControl } from '../shared/dom.js';
import { safe, toast } from '../shared/feedback.js';
import { checkArchive } from '../storage/archive.js';
import { fetchCatalogue } from '../storage/books.js';
import { put, remove } from '../storage/database.js';

export function createBookMenu({ render, router, session, store, privateLibrary }) {
  const pendingDownloads = new Set();
  function downloadButton(b) {
    const label = () => (store.downloads.has(b.id) ? 'Remove offline copy' : 'Save offline');
    const button = btn(label(), async () => {
      if (pendingDownloads.has(b.id)) return;
      pendingDownloads.add(b.id);
      button.disabled = true;
      const removing = store.downloads.has(b.id);
      button.textContent = removing ? 'Removing…' : 'Saving…';
      try {
        if (removing) {
          await remove('offline:' + b.id);
          store.downloads.delete(b.id);
          store.reopen.clear();
        } else {
          const [bytes, JSZip] = await Promise.all([fetchCatalogue(b), loadZip()]);
          const archive = await JSZip.loadAsync(bytes);
          checkArchive(archive, 'EPUB');
          if (!archive.file('META-INF/container.xml')) throw Error('Invalid EPUB download.');
          if (!store.books.includes(b)) return;
          await put('offline:' + b.id, bytes);
          store.downloads.add(b.id);
        }
        if (button.isConnected) $('#dialog').close();
        if (!session.current) render();
        toast(removing ? 'Offline copy removed. Reading progress kept.' : 'Saved for offline reading.');
      } catch (error) {
        button.textContent = 'Retry · ' + label();
        const message = error.name === 'QuotaExceededError' ? 'Not enough browser storage.' : error.message;
        if (button.isConnected) button.after(el('p', message, 'muted'));
        else toast(message);
      } finally {
        button.disabled = false;
        pendingDownloads.delete(b.id);
      }
    });
    return button;
  }

  function setCollection(b) {
    const body = router.dialog('Set collection');
    body.className = 'stack';
    const groups = collectionGroups(store.books);
    const choice = selectControl(
      'Collection',
      [['', 'No collection'], ...groups.map(([name]) => [name, name])],
      b.collection || '',
      () => {}
    );
    field(body, 'Collection', choice);
    const input = el('input');
    input.maxLength = 100;
    field(body, 'Or create a new one', input);
    body.append(
      btn(
        'Save',
        safe(async () => {
          const previous = b.collection;
          const title = input.value.trim().normalize();
          const existing = groups.find(([name]) => name.normalize().toLowerCase() === title.toLowerCase());
          b.collection = existing?.[0] || title || choice.value;
          try {
            await store.save();
          } catch (error) {
            b.collection = previous;
            throw error;
          }
          $('#dialog').close();
          render();
        }),
        'primary'
      )
    );
  }

  function bookMenu(b) {
    const d = router.dialog(b.title || 'Book options');
    d.className = 'stack';
    d.append(el('p', [b.author, b.publisher, b.language].filter(Boolean).join(' · ')));
    d.append(
      btn(
        b.later ? 'Remove from Read later' : 'Read later',
        safe(async () => {
          b.later = !b.later;
          await store.save();
          $('#dialog').close();
          render();
        })
      ),
      b.demo ? downloadButton(b) : el('small', 'Imported · Available offline'),
      btn('Move to Private Library', () => {
        if (pendingDownloads.has(b.id)) d.append(el('p', 'Wait for the offline download to finish first.'));
        else privateLibrary.prompt(b);
      }),
      btn('Set collection', () => setCollection(b)),
      btn('Rename display title', () => {
        router.promptDialog('Rename title', 'Book title:', b.title, title => {
          if (title) {
            for (const word of store.vocabulary) {
              if (!word.bookId && word.book === b.title) word.bookId = b.id;
              if (word.bookId === b.id) word.book = title;
            }
            b.title = title;
            store.save();
            render();
          }
        });
      }),
      btn(b.completed ? 'Mark as unread' : 'Mark as completed', () => {
        b.completed = !b.completed;
        store.save();
        render();
        $('#dialog')?.close();
      }),
      btn('Remove from this device', async () => {
        if (pendingDownloads.has(b.id)) {
          d.append(el('p', 'Wait for the offline download to finish first.'));
          return;
        }
        if (!confirm('Remove this book and its annotations from this device?')) return;
        if (b.demo) {
          try {
            localStorage.setItem('removed_' + b.id, '1');
          } catch {}
        }
        await remove(b.demo ? 'offline:' + b.id : b.id);
        store.downloads.delete(b.id);
        store.reopen.clear();
        store.books = store.books.filter(x => x.id !== b.id);
        store.annotations = store.annotations.filter(x => x.bookId !== b.id);
        await store.save();
        render();
        $('#dialog')?.close();
        toast('Book removed from library.');
      })
    );
  }
  return { bookMenu };
}
