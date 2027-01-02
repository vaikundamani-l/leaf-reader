import { $, btn, el, field } from '../shared/dom.js';
import { safe } from '../shared/feedback.js';
import { commit } from '../storage/database.js';
import { metadata } from '../storage/library.js';
import { extractArticle } from './article.js';
import { articleBook } from './book.js';
import { publicUrl, requestPage } from './fetch.js';

export function createWebReader({ router, session, store, render }) {
  const preferences = new Map();
  let current;
  $('#dialog').addEventListener('close', () => {
    if (!$('#dialog').open && current) {
      current.abort();
      current = null;
    }
  });

  function show(initial = '', follow = false) {
    current?.abort();
    const controller = current = new AbortController();
    const { signal } = controller;
    const panel = router.dialog('Web Reader');
    panel.className = 'stack';
    const form = el('form', undefined, 'stack web-import');
    const address = el('input');
    address.type = 'url';
    address.placeholder = 'https://example.com/story';
    address.autocomplete = 'off';
    address.required = true;
    address.value = initial;
    form.append(el('p', 'Save a public article as a book. Use Explore in Chapters to find related links.'));
    field(form, 'Page address', address);
    const host = initial && new URL(initial).hostname;
    const previous = preferences.get(host);
    function option(label, checked) {
      const row = el('label', undefined, 'web-option');
      const check = el('input');
      check.type = 'checkbox';
      check.checked = checked;
      row.append(check, el('span', label));
      form.append(row);
      return check;
    }
    const relay = option('If direct access fails, allow Jina Reader to fetch public pages on this site.', previous?.relay || false);
    form.append(el('small', 'This sends the full URL to r.jina.ai. Avoid private or signed links. This choice lasts for this tab.'));
    const images = option('Save supported illustrations from the publisher and Blogger', previous?.images ?? true);
    // A remembered relay choice belongs to one publisher. Recheck it
    // when an address is edited before submitting a different site.
    let publisher = host;
    address.addEventListener('input', () => {
      const url = publicUrl(address.value);
      const next = url ? new URL(url).hostname : '';
      if (next === publisher) return;
      publisher = next;
      relay.checked = preferences.get(next)?.relay || false;
    });
    const local = el('details');
    local.append(el('summary', 'Use saved HTML instead'));
    const file = el('input');
    file.type = 'file';
    file.setAttribute('aria-label', 'Saved HTML file');
    file.accept = '.html,.htm,text/html';
    file.onchange = () => {
      if (file.files.length) images.checked = false;
    };
    local.append(el('p', 'Enter the original page address above to resolve links. Choose a saved HTML file to skip the website request.'), file);
    form.append(local);
    const status = el('p', undefined, 'muted');
    status.setAttribute('role', 'status');
    const submit = btn('Save and read', undefined, 'primary');
    const cancel = btn('Cancel', () => $('#dialog').close());
    cancel.type = 'button';
    form.append(status, submit, cancel);
    if (initial) {
      const external = btn('Open in browser', () => window.open(initial, '_blank', 'noopener,noreferrer'));
      external.type = 'button';
      form.append(external);
    }
    panel.append(form);
    const active = () => !signal.aborted && form.isConnected && $('#dialog').open;
    form.onsubmit = safe(async event => {
      event.preventDefault();
      if (submit.disabled || !active()) return;
      const url = publicUrl(address.value);
      if (!url) {
        status.textContent = 'Enter a public HTTPS page address.';
        return;
      }
      const domain = new URL(url).hostname;
      const useRelay = relay.checked;
      const includeImages = images.checked;
      const savedFile = file.files[0];
      const inputs = [submit, address, relay, images, file];
      inputs.forEach(input => input.disabled = true);
      try {
        let entry = store.books.find(b => b.sourceUrl === url);
        if (!savedFile) preferences.set(domain, { relay: useRelay, images: includeImages });
        if (!entry) {
          let html;
          if (savedFile) {
            if (savedFile.size > 3000000) throw Error('Choose an HTML file smaller than 3 MB.');
            html = await savedFile.text();
          } else {
            status.textContent = 'Opening ' + domain + '…';
            try { html = await requestPage({ url }, signal); }
            catch {
              if (!active()) return;
              if (!useRelay) throw Error('Direct access failed. Enable Jina Reader for a public link or choose a saved HTML file.');
              status.textContent = 'Requesting public HTML through Jina Reader…';
              try { html = await requestPage({ url, relay: true }, signal); }
              catch { throw Error('Could not retrieve this public page. Try again later or choose a saved HTML file.'); }
            }
          }
          if (!active()) return;
          const article = extractArticle(html, url);
          status.textContent = 'Preparing ' + article.title + '…';
          const { book, bytes } = await articleBook(article, includeImages, signal);
          if (!active()) return;
          if (session.current?.realBook) {
            book.realBook = true;
            for (const key of ['binding', 'lamp', 'pageMotion']) book[key] = session.current[key];
          }
          entry = book;
          await commit([['shelf:epoch', store.epoch]], [
            [book.id, bytes], ['meta', { ...metadata(store), books: [book, ...store.books],
              epoch: store.epoch }],
          ]);
          store.books.unshift(book);
          if (!session.current) render();
        }
        if (!active()) return;
        if (session.current?.id === entry.id) $('#dialog').close();
        else await router.enterReader(entry, entry.cfi, Boolean(session.current));
      } catch (error) {
        if (active()) status.textContent = error.message;
      } finally {
        inputs.forEach(input => input.disabled = false);
      }
    });
    if (follow) form.requestSubmit();
    else address.focus();
  }

  function followLink(href) {
    const source = session.current?.sourceUrl;
    const url = publicUrl(href);
    if (session.private && url && source && url !== source) {
      const saved = session.private.data.books.find(book => book.sourceUrl === url);
      if (saved) {
        router.enterReader(saved, saved.cfi, true);
        return true;
      }
    }
    if (!source || !url || session.private || url === source ||
        /\.(pdf|epub|png|gif|jpe?g|webp|zip|mp[34])$/i.test(new URL(url).pathname)) return false;
    show(url, publicUrl(source) && new URL(source).origin === new URL(url).origin);
    return true;
  }

  return { show, followLink };
}
