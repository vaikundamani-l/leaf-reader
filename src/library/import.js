import { loadReader } from '../shared/formats.js';
import { $, btn, el, icon } from '../shared/dom.js';
import { toast } from '../shared/feedback.js';
import { uid } from '../shared/id.js';
import { checkArchive } from '../storage/archive.js';
import { commit } from '../storage/database.js';
import { metadata } from '../storage/library.js';
import { audioFormat, comicPages } from '../shared/media.js';
import { convertDocument, picture } from './documents.js';

async function epubDetails(bytes) {
  const ePub = await loadReader();
  const zip = await globalThis.JSZip.loadAsync(bytes);
  checkArchive(zip, 'EPUB');
  if (!zip.file('META-INF/container.xml')) throw Error('Invalid EPUB.');
  const book = ePub();
  try {
    // Metadata can be ready while EPUB.js is still rewriting stylesheet URLs.
    // Wait for both before disposing of the temporary resources.
    await Promise.all([book.open(bytes), book.ready, book.opened]);
    const m = await book.loaded.metadata;
    let cover = null;
    try {
      const url = await book.coverUrl();
      if (url) {
        const blob = await (await fetch(url)).blob();
        if (blob.type.startsWith('image/')) cover = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
      }
    } catch { /* A missing cover does not prevent reading. */ }
    return { title: m.title, author: m.creator, language: m.language, publisher: m.publisher, cover };
  } finally { book.destroy(); }
}

async function prepare(file, files, online, store) {
  const ext = file.name.split('.').pop().toLowerCase();
  const format = ext === 'htm' ? 'html' : ext === 'markdown' ? 'md' : ext;
  const title = file.name.replace(/\.[^.]+$/, '') || 'Untitled';
  if (!['epub','pdf','cbz','txt','md','html','mp3','m4b'].includes(format)) throw Error('Unsupported file type.');
  const max = audioFormat(format) ? 250 : 100;
  if (['txt', 'md', 'html'].includes(format) && file.size > 10000000) throw Error('Choose a document under 10 MB.');
  if (!file.size || file.size > max * 1024 * 1024) throw Error('Choose a non-empty file up to ' + max + ' MB.');
  let bytes = await file.arrayBuffer();
  const hash = crypto.subtle ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
    .map(v => v.toString(16).padStart(2, '0')).join('') : null;
  if (hash && store.books.some(b => b.hash === hash)) throw Error('Already in your library.');
  let book = { id: uid(), title, format, author: 'Local file', added: Date.now(), progress: 0 };
  if (['md','html','txt'].includes(format)) {
    ({ book, bytes } = await convertDocument(bytes, format, title, files, online));
  } else if (format === 'epub') {
    const details = await epubDetails(bytes);
    Object.assign(book, details, { title: details.title || title, author: details.author || 'Unknown author' });
  } else if (format === 'cbz') {
    book.pageCount = (await comicPages(bytes)).length;
    book.category = 'Comics';
  } else if (format === 'pdf') {
    if (!new TextDecoder().decode(bytes.slice(0, 1024)).includes('%PDF-')) throw Error('Invalid PDF.');
    book.category = 'Documents';
  } else {
    book.category = 'Audiobooks';
    if (format === 'm4b' && new TextDecoder().decode(bytes.slice(4, 8)) !== 'ftyp')
      throw Error('Invalid M4B container.');
  }
  book.hash = hash;
  await commit([['shelf:epoch', store.epoch]], [
    [book.id, bytes], ['meta', { ...metadata(store), epoch: store.epoch, books: [book, ...store.books] }],
  ]);
  store.books.unshift(book);
}

export function bindImports({ render, store, router, web }) {
  let importing = false;
  async function importFiles(files, online = false) {
    if (importing) return toast('Wait for the current import to finish.');
    const books = files.filter(file => !picture.test(file.name));
    if (!books.length) return toast('Select a document with its images.');
    importing = true;
    const errors = [];
    try {
      for (const file of books) {
        toast('Importing ' + file.name + '…');
        try { await prepare(file, files, online, store); }
        catch (error) { errors.push(file.name + ' · ' + error.message); }
      }
      const count = books.length - errors.length;
      render();
      if (errors.length && $('#reader').hidden && !$('#dialog').open) {
        const d = router.dialog('Import results');
        d.className = 'stack';
        d.append(el('p', count + ' of ' + books.length + ' added to your shelf.'));
        for (const error of errors) d.append(el('p', error));
      } else toast(errors[0] || (count === 1 ? 'Book added to your shelf.' : count + ' books added.'));
    } finally { importing = false; }
  }

  const input = $('#files');
  $('#import').onclick = () => {
    const d = router.dialog('Import books');
    d.className = 'import-menu';
    function choice(id, label, hint, glyph, action) {
      const button = btn('', action);
      button.id = id;
      const copy = el('span');
      copy.append(el('strong', label), el('small', hint));
      button.append(icon(glyph), copy, icon('next'));
      d.append(button);
    }
    choice('choose-files', 'Choose files', 'EPUB, PDF, TXT, Markdown, HTML, CBZ, MP3 or M4B', 'folder', () => input.click());
    choice('choose-web', 'Web Reader', 'Paste a link to save a story or article.', 'globe', () => web.show());
    const label = el('label', undefined, 'web-option');
    const online = el('input');
    online.type = 'checkbox';
    online.id = 'fetch-pictures';
    label.append(online, el('span', 'Download linked images in Markdown and HTML'));
    d.append(label, el('small', 'For offline images, select the document and its image files together.'));
  };
  input.onchange = () => {
    const files = Array.from(input.files);
    input.value = '';
    if (!files.length) return;
    const online = $('#dialog').open && $('#fetch-pictures')?.checked;
    if ($('#dialog').open) $('#dialog').close();
    importFiles(files, online);
  };
  document.addEventListener('dragover', e => {
    e.preventDefault();
    document.body.classList.add('drop');
  });
  document.addEventListener('dragleave', () => document.body.classList.remove('drop'));
  document.addEventListener('drop', e => {
    e.preventDefault();
    document.body.classList.remove('drop');
    if ($('#reader').hidden && e.dataTransfer?.files?.length) importFiles([...e.dataTransfer.files]);
  });
}
