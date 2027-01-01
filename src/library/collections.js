import { searchFor } from './filters.js';
import { btn, el, icon } from '../shared/dom.js';

// Membership lives on the book, so old backups and the shelf filter share it.
export function collectionGroups(books) {
  const groups = new Map();
  for (const b of books) {
    if (typeof b.collection !== 'string' || !b.collection.trim()) continue;
    if (!groups.has(b.collection)) groups.set(b.collection, []);
    groups.get(b.collection).push(b);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b));
}

export function collectionChanges(books, previous, name, selected) {
  const changes = [];
  for (const book of books) {
    if (selected.has(book.id)) {
      if (book.collection !== name) changes.push([book, name]);
    } else if (previous && book.collection === previous) {
      changes.push([book, '']);
    }
  }
  return changes;
}

// Persist all memberships together. Keep the same book objects for the reader
// and restore their exact previous shape if the IndexedDB transaction fails.
export async function saveMemberships(store, changes) {
  const original = changes.map(([book]) => [book, book.collection]);
  for (const [book, value] of changes) book.collection = value;
  try {
    await store.save();
  } catch (error) {
    for (const [book, value] of original) {
      if (value === undefined) delete book.collection;
      else book.collection = value;
    }
    throw error;
  }
}

export function showCollections(container, books, { dialog, openShelf, commit }) {
  const groups = collectionGroups(books);
  const create = btn('New collection', () => edit(), 'primary create-collection');
  create.prepend(icon('plus'));
  create.disabled = !books.length;
  container.append(
    el('h1', 'Collections'),
    el('p', 'Group books by course, topic or reading list. Each book belongs to one collection.', 'subtitle'),
    create
  );

  const list = el('div', undefined, 'collections');
  for (const [name, members] of groups) {
    const row = el('article', undefined, 'collection-row');
    const details = el('div');
    details.append(
      el('h2', name),
      el('span', members.length === 1 ? '1 book' : members.length + ' books', 'muted')
    );
    const open = btn('', () => openShelf(name));
    open.append(icon('folder'), details);
    const manage = btn('Edit', () => edit(name, members));
    manage.setAttribute('aria-label', 'Edit ' + name);
    row.append(open, manage);
    list.append(row);
  }
  if (!groups.length)
    list.append(
      el(
        'p',
        books.length
          ? 'Create your first collection to organize your shelf.'
          : 'Import a book to start a collection.',
        'empty'
      )
    );
  container.append(list);

  function edit(previous = '', members = []) {
    const body = dialog(previous ? 'Edit collection' : 'New collection');
    body.className = '';
    const form = el('form', undefined, 'collection-form');
    const label = el('label', 'Collection name');
    const name = el('input');
    name.value = previous;
    name.placeholder = 'e.g. Weekend reading';
    name.required = true;
    name.maxLength = 100;
    name.oninput = () => name.setCustomValidity('');
    label.append(name);
    const search = el('input');
    search.type = 'search';
    search.placeholder = 'Find books to add';
    search.setAttribute('aria-label', search.placeholder);
    const selected = new Set(members.map(b => b.id));
    const options = el('div', undefined, 'collection-options');
    const status = el('div', undefined, 'muted');
    status.setAttribute('role', 'status');
    const controls = el('div', undefined, 'collection-actions');
    const save = btn('Save collection', undefined, 'primary');
    const remove = btn('Delete collection', async () => {
      if (
        confirm('Delete this collection? All books, notes and reading positions will stay in your library.')
      ) {
        await submit('', new Set());
      }
    });
    remove.type = 'button';
    remove.hidden = !previous;
    controls.append(remove, save);
    const ordered = [...books].sort((a, b) => Number(selected.has(b.id)) - Number(selected.has(a.id)));
    const moving = () =>
      books.filter(b => selected.has(b.id) && b.collection && b.collection !== previous).length;
    function count() {
      const moves = moving();
      status.textContent =
        selected.size + ' selected' + (moves ? ' · Moving ' + moves + ' from other collections' : '');
      save.disabled = !selected.size;
    }
    function draw() {
      options.replaceChildren();
      const match = searchFor(search.value);
      const fragment = document.createDocumentFragment();
      for (const b of ordered) {
        if (!match([b.title, b.author, b.collection])) continue;
        const item = el('label');
        const check = el('input');
        check.type = 'checkbox';
        check.checked = selected.has(b.id);
        check.onchange = () => {
          if (check.checked) selected.add(b.id);
          else selected.delete(b.id);
          count();
        };
        const detail = el('span', b.title);
        detail.append(el('small', [b.author, b.collection].filter(Boolean).join(' · '), 'muted'));
        item.append(check, detail);
        fragment.append(item);
      }
      if (!fragment.childElementCount) fragment.append(el('p', 'No matching books.'));
      options.append(fragment);
      options.scrollTop = 0;
    }
    async function submit(title, ids) {
      save.disabled = remove.disabled = true;
      try {
        await commit(collectionChanges(books, previous, title, ids), title);
      } catch {
        status.textContent = 'Could not save this collection. Check browser storage and try again.';
        save.disabled = remove.disabled = false;
      }
    }
    form.onsubmit = async event => {
      event.preventDefault();
      if (save.disabled) return;
      const value = name.value.trim().normalize();
      const duplicate = groups.some(
        ([other]) => other !== previous && other.normalize().toLowerCase() === value.toLowerCase()
      );
      if (!value || duplicate) {
        name.setCustomValidity(
          duplicate ? 'This collection already exists. Choose another name.' : 'Enter a collection name.'
        );
        name.reportValidity();
        return;
      }
      if (moving() && !confirm('Move the selected books out of their previous collections?')) return;
      await submit(value, selected);
    };
    search.oninput = draw;
    search.onkeydown = event => {
      if (event.key === 'Enter') event.preventDefault();
    };
    form.append(label, search, options, status, controls);
    body.append(form);
    count();
    draw();
    name.focus();
  }
}
