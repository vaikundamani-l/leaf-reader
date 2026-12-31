import { loadReader } from '../shared/formats.js';
import { $ } from '../shared/dom.js';
import { toast } from '../shared/feedback.js';
import { uid } from '../shared/id.js';
import { checkArchive } from '../storage/archive.js';
import { put } from '../storage/database.js';

export function bindImports({ render, store }) {
  async function importFiles(files) {
    for (const file of files) {
      if (!file.name.toLowerCase().endsWith('.epub')) {
        toast('Please choose an EPUB file.');
        continue;
      }
      if (file.size > 100 * 1024 * 1024) {
        toast('Please use an EPUB smaller than 100 MB.');
        continue;
      }
      toast('Importing ' + file.name + '…');
      let temp;
      try {
        const data = await file.arrayBuffer();
        const hash = crypto.subtle
          ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)))
              .map(v => v.toString(16).padStart(2, '0'))
              .join('')
          : null;
        if (hash && store.books.some(b => b.hash === hash)) {
          toast('This book is already in your library.');
          continue;
        }
        const ePub = await loadReader();
        const zip = await globalThis.JSZip.loadAsync(data);
        checkArchive(zip, 'EPUB');
        if (!zip.file('META-INF/container.xml')) throw Error('This file is not a valid EPUB.');
        temp = ePub(data);
        await temp.ready;
        const m = await temp.loaded.metadata;
        let coverData = null;
        try {
          const url = await temp.coverUrl();
          if (url) {
            const blob = await (await fetch(url)).blob();
            if (blob.type.startsWith('image/')) {
              coverData = await new Promise(resolve => {
                const r = new FileReader();
                r.onload = () => resolve(r.result);
                r.readAsDataURL(blob);
              });
            }
          }
        } catch {}
        const id = uid();
        await put(id, data);
        store.books.unshift({
          id,
          hash,
          title: m.title || file.name.replace(/\.epub$/i, ''),
          author: m.creator || 'Unknown author',
          language: m.language,
          publisher: m.publisher,
          cover: coverData,
          added: Date.now(),
          progress: 0,
        });
        await store.save();
        toast('Book added to your shelf.');
      } catch (e) {
        toast('Could not import ' + file.name + ': ' + e.message);
      } finally {
        temp?.destroy();
      }
    }
    render();
  }

  const importBtn = $('#import');
  if (importBtn) importBtn.onclick = () => $('#files')?.click();
  const filesInput = $('#files');
  if (filesInput)
    filesInput.onchange = e => {
      const files = [...e.target.files];
      e.target.value = '';
      importFiles(files);
    };

  document.addEventListener('dragover', e => {
    e.preventDefault();
    document.body.classList.add('drop');
  });
  document.addEventListener('dragleave', () => document.body.classList.remove('drop'));
  document.addEventListener('drop', e => {
    e.preventDefault();
    document.body.classList.remove('drop');
    if (e.dataTransfer?.files?.length) importFiles(e.dataTransfer.files);
  });
}
