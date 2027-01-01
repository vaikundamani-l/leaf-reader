import { bookCard, spotlight } from './cards.js';
import { showCollections } from './collections.js';
import { languageOf, shelfBooks } from './filters.js';
import { langs } from '../settings/preferences.js';
import { $, btn, el, field, icon, iconButton, selectControl } from '../shared/dom.js';
import { safe, toast } from '../shared/feedback.js';

export function createLibrary({ app, bookMenu, render, router, store, privateLibrary }) {
  let query = '',
    filter = 'all',
    category = '';

  let collection = '',
    language = '',
    statusFilter = '',
    refining = false;

  let revision = 0;
  function resetFilters() {
    revision++;
    query = category = collection = language = statusFilter = '';
    filter = 'all';
    shelfLimit = shelfBatch;
  }

  function renderLibrary(c) {
    const heading = {
      library: 'My library',
      reading: 'Currently reading',
      favorites: 'Favorites',
      completed: 'Completed',
    };
    const count = el('span');
    count.id = 'shelf-count';
    count.setAttribute('role', 'status');
    $('#breadcrumb').replaceChildren(el('h1', heading[app.view]), count);
    if (app.view === 'library') {
      const actions = el('div', undefined, 'library-actions');
      const lock = btn('Private Library', () => privateLibrary.prompt());
      lock.className = 'open-private';
      lock.prepend(icon('lock'));
      actions.append(lock);
      c.append(actions);
      const feature = spotlight(store.books, router.enterReader);
      if (feature) c.append(feature);
    }

    const toolbar = el('div', undefined, 'shelf-bar');
    const tools = el('div', undefined, 'tools');
    const search = el('input');
    search.type = 'search';
    search.placeholder = 'Search library';
    search.value = query;
    search.setAttribute('aria-label', 'Search your books');
    search.oninput = () => {
      query = search.value;
      drawGrid();
    };
    const find = el('label', undefined, 'shelf-search');
    find.append(icon('search'), search, el('kbd', '/'));
    const panel = el('div', undefined, 'refine');
    panel.id = 'refine';
    panel.hidden = !refining;
    const toggle = btn('Filters', () => {
      refining = !refining;
      panel.hidden = !refining;
      toggle.setAttribute('aria-expanded', String(refining));
    });
    toggle.id = 'refine-toggle';
    toggle.setAttribute('aria-expanded', String(refining));
    toggle.setAttribute('aria-controls', panel.id);
    const layout = iconButton(
      store.prefs.list ? 'grid' : 'list',
      store.prefs.list ? 'Switch to grid view' : 'Switch to list view',
      () => {
        store.prefs.list = !store.prefs.list;
        store.save();
        render();
        $('#shelf-layout').focus();
      }
    );
    layout.id = 'shelf-layout';
    tools.append(find, toggle, layout);
    const control = (label, options, value, change) => {
      field(
        panel,
        label,
        selectControl(label, options, value, v => {
          change(v);
          drawGrid();
        })
      );
    };
    control(
      'Sort books',
      [
        ['recent', 'Recently added'],
        ['opened', 'Recently opened'],
        ['title', 'Title A–Z'],
        ['author', 'Author A–Z'],
        ['progress', 'Reading progress'],
      ],
      store.prefs.sort,
      v => {
        store.prefs.sort = v;
        store.save();
      }
    );
    const unique = field =>
      [...new Set(store.books.map(field).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const categories = unique(b => b.category);
    const collections = unique(b => b.collection);
    if (!categories.includes(category)) category = '';
    if (!collections.includes(collection)) collection = '';
    if (categories.length)
      control(
        'Filter by category',
        [['', 'All categories'], ...categories.map(v => [v, v])],
        category,
        v => (category = v)
      );
    if (collections.length)
      control(
        'Collection',
        [['', 'All collections'], ...collections.map(v => [v, v])],
        collection,
        v => (collection = v)
      );
    const codes = unique(languageOf);
    if (!codes.includes(language)) language = '';
    control(
      'Language',
      [['', 'All languages'], ...codes.map(v => [v, langs[v] || v])],
      language,
      v => (language = v)
    );
    if (app.view === 'library' || app.view === 'favorites')
      control(
        'Status',
        [
          ['', 'Any progress'],
          ['unread', 'Unread'],
          ['started', 'In progress'],
          ['finished', 'Completed'],
        ],
        statusFilter,
        v => (statusFilter = v)
      );

    const tabs = el('div', undefined, 'tabs shelf-tabs');
    for (const [v, t] of [
      ['all', 'All books'],
      ['later', 'Read later'],
      ['offline', 'Offline'],
      ['own', 'My imports'],
      ['demo', 'Catalogue'],
    ]) {
      const tab = btn(
        t,
        () => {
          filter = v;
          for (const item of tabs.children) {
            item.classList.toggle('active', item === tab);
            item.setAttribute('aria-pressed', String(item === tab));
          }
          drawGrid();
        },
        filter === v ? 'active' : ''
      );
      tab.setAttribute('aria-pressed', String(filter === v));
      tabs.append(tab);
    }
    toolbar.append(tabs, tools);
    c.append(toolbar, panel);
    const summary = el('div', undefined, 'shelf-summary');
    const activeFilters = el('span');
    activeFilters.id = 'active-filters';
    const reset = btn('Clear filters', () => {
      resetFilters();
      render();
      $('.tools input').focus();
    });
    reset.id = 'shelf-reset';
    summary.append(activeFilters, reset);
    c.append(summary);
    const grid = el('div');
    grid.id = 'books';
    const more = el('div', undefined, 'more-books');
    c.append(grid, more);
    drawGrid(true);
  }

  const shelfBatch = 24;
  let shelfLimit = shelfBatch;

  const toggleFavorite = safe(async (b, update) => {
    b.favorite = !b.favorite;
    update();
    try {
      await store.save();
    } catch (error) {
      b.favorite = !b.favorite;
      update();
      throw error;
    }
    if (app.view === 'favorites') drawGrid(true);
  });

  function drawGrid(keepLimit = false) {
    const grid = $('#books');
    if (!grid) return;
    grid.className = store.prefs.list ? 'list' : 'grid';
    grid.replaceChildren();
    const state = {
      category,
      collection,
      language,
      status: statusFilter,
      filter,
      view: app.view,
      query,
      sort: store.prefs.sort,
    };
    const shown = shelfBooks(store.books, state, store.downloads);
    const applied = [category, collection, language, statusFilter].filter(Boolean).length;
    const toggle = $('#refine-toggle');
    toggle.replaceChildren(icon('filter'), el('span', applied ? 'Filters (' + applied + ')' : 'Filters'));
    $('#shelf-count').textContent = shown.length + (shown.length === 1 ? ' book' : ' books');
    const refined = query.trim() || applied;
    const hero = $('.hero');
    if (hero) hero.hidden = !!refined || filter !== 'all';
    $('.shelf-summary').hidden = !refined && filter === 'all';
    const active = [
      query.trim() && '“' + query.trim() + '”',
      category,
      collection,
      langs[language] || language,
      { unread: 'Unread', started: 'In progress', finished: 'Completed' }[statusFilter],
    ].filter(Boolean);
    $('#active-filters').textContent = active.join(' · ') || $('.shelf-tabs .active').textContent;
    $('#shelf-reset').hidden = !refined && filter === 'all';
    if (!keepLimit) shelfLimit = shelfBatch;
    const more = $('.more-books');
    let rendered = 0;
    function appendBatch() {
      const fragment = document.createDocumentFragment();
      while (rendered < Math.min(shown.length, shelfLimit)) {
        const b = shown[rendered++];
        fragment.append(
          bookCard(b, {
            openBook: router.enterReader,
            options: bookMenu,
            toggleFavorite,
            offline: !b.demo || store.downloads.has(b.id),
          })
        );
      }
      grid.append(fragment);
      more.replaceChildren();
      more.hidden = rendered === shown.length;
      if (!more.hidden) {
        const extend = btn('Show more books', event => {
          const firstNew = rendered;
          shelfLimit += shelfBatch;
          appendBatch();
          if (!event.detail) grid.children[firstNew]?.querySelector('.book-open').focus();
        });
        more.append(extend, el('span', rendered + ' of ' + shown.length));
      }
    }
    appendBatch();
    if (!shown.length) {
      const empty = el('div', undefined, 'empty');
      const hints = {
        later: 'Open a book’s ••• menu and choose Read later.',
        offline: 'Import a book or choose Save offline in a book’s ••• menu.',
        own: 'Import a book or article to see it here.',
        demo: 'No catalogue books here.',
      };
      const views = {
        favorites: 'Tap ♡ on a book to add it to Favorites.',
        completed: 'Finished books will appear here.',
        reading: 'Open a book to start reading.',
        library: 'Import a book or article to get started.',
      };
      empty.append(
        el(
          'p',
          refined ? 'No matches. Try fewer keywords or clear the filters.' : hints[filter] || views[app.view]
        )
      );
      if (!refined && (filter === 'own' || filter === 'offline' || !store.books.length)) {
        empty.append(btn('＋ Import books', () => $('#import').click(), 'primary'));
      }
      grid.append(empty);
    }
  }

  function collectionsPage(container) {
    showCollections(container, store.books, {
      dialog: router.dialog,
      openShelf(name) {
        router.showShelf('library', name);
      },
      async commit(changes, name) {
        const original = changes.map(([b]) => [b, b.collection]);
        for (const [b, value] of changes) b.collection = value;
        try {
          await store.save();
        } catch (error) {
          for (const [b, value] of original) b.collection = value;
          throw error;
        }
        $('#dialog').close();
        render();
        toast(name ? 'Collection saved.' : 'Collection removed. All books kept.');
      },
    });
  }

  function setCollectionFilter(name) {
    collection = name;
  }
  function showOffline() {
    router.showShelf('library');
    filter = 'offline';
    render();
  }
  return {
    renderLibrary, collectionsPage, resetFilters, setCollectionFilter, showOffline,
    get revision() { return revision; },
    get selection() { return { collection, filter }; },
  };
}
