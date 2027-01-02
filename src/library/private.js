import { $, btn, el, field } from '../shared/dom.js';
import { safe, toast } from '../shared/feedback.js';
import { hasVault, unlock } from '../storage/vault.js';

// Only reader controllers see the unlocked records. Shelf views, exports,
// search, charts and imports always use the ordinary library.
export function readerStorage(store, session) {
  return new Proxy(store, {
    get(target, name) {
      const vault = session.private;
      if (vault) {
        if (name === 'save') return vault.save;
        if (name === 'readPrivate') return vault.read;
        if (Object.hasOwn(vault.data, name)) return vault.data[name];
      }
      return target[name];
    },
  });
}

export function createPrivateLibrary({ store, session, router, render, closeReader, resetFilters }) {
  const modal = $('#dialog');
  const channel = typeof BroadcastChannel !== 'undefined' && new BroadcastChannel('leaf-shelf-change');
  let pending = Promise.resolve();
  let panel;
  function clearReaderLabels() {
    for (const id of ['reader-title', 'position', 'reader-loading-text', 'toast']) {
      const node = $('#' + id);
      node.textContent = '';
      node.removeAttribute('title');
    }
    $('#position').setAttribute('aria-label', 'Jump to page or percentage');
    $('#reader-progress').value = 0;
    $('#bookmark').classList.remove('marked');
    $('#bookmark').title = 'Bookmark this page';
  }

  function ended() {
    const vault = session.private;
    if (!vault) return;
    pending = vault.save().catch(() => toast('Could not save the private reading position.'));
    session.private = null;
    session.privateRoutes.clear();
    store.reopen.clear();
    clearReaderLabels();
    $('#dialog-body').replaceChildren();
    $('#dialog-title').textContent = '';
  }
  function discardPanel() {
    if (!panel) return;
    panel.querySelector('form')?.reset();
    panel.remove();
    panel = null;
    $('#dialog-title').textContent = '';
  }
  modal.addEventListener('close', () => {
    if (!modal.open) discardPanel();
  });
  function lock() {
    if (panel || session.private) {
      discardPanel();
      modal.close();
      if (session.private) {
        closeReader();
        router.writeRoute(router.shelfRoute(), true);
      }
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) lock();
  });
  window.addEventListener('pagehide', lock);
  if (channel) channel.onmessage = () => {
    lock();
    location.reload();
  };

  async function move(vault, book, intoPrivate, container) {
    const message = el('p', intoPrivate ? 'Encrypting book…' : 'Restoring book…', 'muted');
    container.replaceChildren(message);
    try {
      await vault.transfer(store, book, intoPrivate);
      channel?.postMessage('changed');
      resetFilters();
      clearReaderLabels();
      if (container.isConnected) modal.close();
      render();
      toast(intoPrivate ? 'Moved to Private Library and locked.' : 'Returned to My library.');
    } catch (error) {
      if (container.isConnected) message.textContent = error.message;
      else toast(error.message);
    }
  }

  function showBooks(vault, container) {
    container.replaceChildren();
    const header = el('div', undefined, 'private-header');
    header.append(el('small', 'Locks on exit or when you leave this tab.'), btn('Lock now', lock));
    container.append(header);
    if (!vault.data.books.length) container.append(el('p', 'Use Book options on your shelf to move a book here.'));
    for (const book of vault.data.books) {
      const row = el('div', undefined, 'private-row');
      const read = btn('', safe(async () => {
        if (!container.isConnected || document.hidden) return;
        session.private = vault;
        store.reopen.clear();
        discardPanel();
        await router.enterReader(book);
      }));
      read.append(el('strong', book.title), el('small', book.author + ' · ' + Math.round(book.progress || 0) + '% read'));
      row.append(read, btn('Move back', () => {
        if (confirm('Return this book and its reading history to My library?')) move(vault, book, false, container);
      }));
      container.append(row);
    }
  }
  const prompt = safe(async book => {
    const body = router.dialog('Private Library');
    body.className = 'stack';
    const container = panel = el('div', undefined, 'stack');
    body.append(container);
    await pending;
    const creating = !await hasVault();
    if (!container.isConnected || !modal.open) return;
    const form = el('form', undefined, 'stack');
    const description = book
      ? 'Move this book, reading history, notes and saved words off your regular shelf.'
      : 'Unlock to read your private books on this device.';
    form.append(el('p', creating ? 'Create a password for your encrypted library on this device.' : description));
    function password(label) {
      const input = el('input');
      input.type = 'password';
      input.autocomplete = creating ? 'new-password' : 'current-password';
      input.required = true;
      input.minLength = creating ? 10 : 1;
      return field(form, label, input);
    }
    const first = password(creating ? 'New password · 10 or more characters' : 'Password');
    const second = creating && password('Confirm password');
    if (creating) form.append(el('small',
      'Keep your password and original files. There is no password reset. Clearing site data deletes private books. Regular backups exclude them.'));
    const error = el('small');
    error.setAttribute('role', 'alert');
    const submit = btn(book ? 'Move to Private Library' : creating ? 'Create Private Library' : 'Unlock', undefined, 'primary');
    form.append(error, submit);
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled) return;
      if (second && first.value !== second.value) {
        error.textContent = 'Passwords do not match.';
        return;
      }
      submit.disabled = true;
      error.textContent = 'Opening…';
      try {
        const vault = await unlock(first.value, creating);
        form.reset();
        if (!container.isConnected || !modal.open || document.hidden) return;
        if (book) return await move(vault, book, true, container);
        if (creating) await vault.save();
        if (container.isConnected && modal.open) showBooks(vault, container);
      } catch (e) {
        error.textContent = e.message;
        submit.disabled = false;
      }
    };
    container.append(form);
    first.focus();
  });
  return { prompt, ended };
}
