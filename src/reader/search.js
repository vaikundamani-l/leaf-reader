import { btn, el } from '../shared/dom.js';

const limit = 300;
const word = '[\\p{L}\\p{M}\\p{N}_]';

export function literalPattern(query, { wholeWord, matchCase } = {}) {
  const text = query.trim();
  if (!text) throw Error('Enter a word or phrase.');
  const literal = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(
    wholeWord ? '(?<!' + word + ')' + literal + '(?!' + word + ')' : literal,
    matchCase ? 'gu' : 'giu'
  );
}

// Keep inline emphasis in the same text run, never join different paragraphs.
// Original UTF-16 offsets are required for EPUB CFIs, including Tamil and emoji.
function* textRuns(doc) {
  const walker = doc.createTreeWalker(doc.body || doc.documentElement, NodeFilter.SHOW_TEXT);
  let block,
    text = '',
    nodes = [];
  for (let node; (node = walker.nextNode());) {
    const parent = node.parentElement;
    if (!parent || parent.closest('script,style,svg,noscript,[hidden]')) continue;
    const container = parent.closest('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,td,th,div,section,body');
    if (nodes.length && container !== block) {
      yield { text, nodes };
      text = '';
      nodes = [];
    }
    block = container;
    nodes.push({ node, offset: text.length });
    text += node.data;
  }
  if (nodes.length) yield { text, nodes };
}

function passage(section, nodes, text, match) {
  const start = match.index;
  const end = start + match[0].length;
  const first = nodes.findLast(item => item.offset <= start);
  const last = nodes.findLast(item => item.offset < end);
  const range = first.node.ownerDocument.createRange();
  range.setStart(first.node, start - first.offset);
  range.setEnd(last.node, end - last.offset);
  return {
    cfi: section.cfiFromRange(range),
    before: (start > 60 ? '…' : '') + text.slice(Math.max(0, start - 60), start),
    hit: match[0],
    after: text.slice(end, end + 75) + (end + 75 < text.length ? '…' : ''),
  };
}

// A private document avoids unloading a section the reader or indexer still needs.
async function searchDocument(book, section, active) {
  if (section.document) return section.document;
  const doc = await book.load(section.url);
  if (active()) await section.hooks.content.trigger(doc, section);
  return doc;
}

export async function scanBook(book, sections, pattern, active, report) {
  let count = 0,
    skipped = 0,
    completed = 0,
    batch = [];
  let lastYield = performance.now();
  function publish() {
    report({ batch, completed, total: sections.length, count, skipped, capped: count === limit });
    batch = [];
  }
  async function pause() {
    publish();
    await new Promise(resolve => setTimeout(resolve, 0));
    lastYield = performance.now();
  }
  for (const section of sections) {
    if (!active()) return;
    let doc;
    try {
      doc = await searchDocument(book, section, active);
    } catch (error) {
      if (!active()) return;
      skipped++;
      completed++;
      continue;
    }
    if (!active()) return;
    for (const { text, nodes } of textRuns(doc)) {
      for (const match of text.matchAll(pattern)) {
        batch.push(passage(section, nodes, text, match));
        count++;
        if (count === limit) return publish();
        if (batch.length >= 20) {
          await pause();
          if (!active()) return;
        }
      }
      if (performance.now() - lastYield > 12) {
        await pause();
        if (!active()) return;
      }
    }
    completed++;
    if (batch.length || performance.now() - lastYield > 12) await pause();
  }
  if (active()) publish();
}

export function showBookSearch(body, book, currentIndex, jump, isOpen) {
  body.className = 'book-search';
  const form = el('form', undefined, 'book-search-form');
  const input = el('input');
  input.type = 'search';
  input.placeholder = 'Find a word or phrase';
  input.setAttribute('aria-label', input.placeholder);
  input.enterKeyHint = 'search';
  input.required = true;
  input.maxLength = 256;
  const submit = btn('Search', undefined, 'primary');
  submit.type = 'submit';
  const options = el('div', undefined, 'search-options');
  function option(text) {
    const field = el('label', text);
    const check = el('input');
    check.type = 'checkbox';
    field.prepend(check);
    options.append(field);
    return check;
  }
  const whole = option('Whole words');
  const exact = option('Match case');
  const here = option('Current section');
  here.disabled = !Number.isInteger(currentIndex);
  const progress = el('div', undefined, 'search-progress');
  const status = el('span', undefined, 'muted');
  status.setAttribute('role', 'status');
  const results = el('div', undefined, 'stack search-results');
  let generation = 0;
  const stop = btn('Stop', () => {
    generation++;
    status.textContent = 'Stopped · ' + results.childElementCount + ' matches';
    stop.hidden = true;
  });
  stop.hidden = true;
  progress.append(status, stop);
  form.oninput = () => {
    generation++;
    results.replaceChildren();
    status.textContent = '';
    stop.hidden = true;
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const term = input.value.trim();
    if (!term) {
      input.focus();
      return;
    }
    const token = ++generation;
    const active = () => token === generation && form.isConnected && isOpen();
    results.replaceChildren();
    status.textContent = 'Searching…';
    stop.hidden = false;
    try {
      const pattern = literalPattern(term, { wholeWord: whole.checked, matchCase: exact.checked });
      const sections = book.spine.spineItems.filter(s => !here.checked || s.index === currentIndex);
      await scanBook(book, sections, pattern, active, ({ batch, completed, total, count, skipped, capped }) => {
        let label = count + (count === 1 ? ' match' : ' matches');
        if (capped) label = 'First ' + count + ' matches · Narrow your search to see more';
        else if (completed < total) label += ' · Searching section ' + (completed + 1) + ' of ' + total;
        if (skipped) label += ' · ' + skipped + ' skipped';
        status.textContent = label;
        const fragment = document.createDocumentFragment();
        for (const { cfi, before, hit, after } of batch) {
          const result = btn('', () => jump(cfi));
          result.append(before, el('mark', hit), after);
          fragment.append(result);
        }
        results.append(fragment);
      });
    } catch {
      if (active()) status.textContent = 'Search interrupted. Try another section or phrase.';
    } finally {
      if (active()) stop.hidden = true;
    }
  };
  form.append(input, submit, options);
  body.append(form, progress, results);
  input.focus();
}
