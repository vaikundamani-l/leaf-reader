import assert from 'node:assert/strict';
import { chapterAt } from '../../src/reader/navigation.js';
import { literalPattern, scanBook } from '../../src/reader/search.js';
import { collectionGroups, collectionChanges, saveMemberships } from '../../src/library/collections.js';
import { featuredBooks } from '../../src/library/cards.js';

const books = [
  { id: 'a', collection: 'A' },
  { id: 'b', collection: 'A', later: true },
  { id: 'c', collection: 'B', opened: 1 },
  { id: 'd', opened: 4, completed: true },
  { id: 'e', opened: 2 },
];
assert.deepEqual(
  featuredBooks(books).map(b => b.id),
  ['e', 'c', 'b', 'a']
);
assert.deepEqual(
  collectionGroups(books).map(([key, rows]) => [key, rows.length]),
  [
    ['A', 2],
    ['B', 1],
  ]
);
assert.deepEqual(collectionChanges(books, 'A', 'Renamed', new Set(['a', 'c'])), [
  [books[0], 'Renamed'],
  [books[1], ''],
  [books[2], 'Renamed'],
]);
assert.deepEqual(collectionChanges(books, 'A', '', new Set()), [
  [books[0], ''],
  [books[1], ''],
]);
assert.equal(books[0].collection, 'A', 'Previewing changes cannot modify books');
const original = structuredClone(books);
const selected = new Set(['a', 'c', 'd']);
const edits = collectionChanges(books, 'A', 'Renamed', selected);
await assert.rejects(saveMemberships({ save: async () => { throw Error('Storage full'); } }, edits), /Storage full/);
assert.deepEqual(books, original, 'A failed transfer must restore all memberships');
let writes = 0;
const store = { save: async () => { writes++; } };
await saveMemberships(store, edits);
assert.equal(writes, 1);
assert.deepEqual(collectionGroups(books).map(([name, entries]) => [name, entries.length]), [['Renamed', 3]]);
await saveMemberships(store, collectionChanges(books, 'Renamed', '', new Set()));
assert.equal(collectionGroups(books).length, 0);
assert.deepEqual(books.map(({ collection, ...rest }) => rest), original.map(({ collection, ...rest }) => rest));
console.log('PASS reading order and non-destructive collection edits');

const chapters = [{ cfi: 6 }, { cfi: 3, label: 'first' }, { cfi: 8 }, { cfi: 3, label: 'second' }];
const book = { leafChapterPositions: chapters };
const compare = (a, b) => a - b;
assert.equal(chapterAt(book, 0, compare), null);
assert.equal(chapterAt(book, 3, compare).label, 'second');
assert.equal(chapterAt(book, 7, compare).cfi, 6);
assert.equal(chapterAt(book, 100, compare).cfi, 8);
assert.deepEqual(
  chapters.map(chapter => chapter.cfi),
  [6, 3, 8, 3]
);
console.log('PASS chapter lookup with duplicate and out-of-order positions');

const hits = (text, phrase, options = { wholeWord: true }) =>
  Array.from(text.matchAll(literalPattern(phrase, options)), m => m[0]);
assert.deepEqual(hits('சட்டம் சட்டங்கள் சட்டம்.', 'சட்டம்'), ['சட்டம்', 'சட்டம்']);
assert.deepEqual(hits('மணி மண்', 'ண'), []);
assert.deepEqual(hits('Leaf LEAF leaflet', 'leaf'), ['Leaf', 'LEAF']);
assert.deepEqual(hits('Leaf LEAF leaflet', 'Leaf', { matchCase: true }), ['Leaf']);
assert.deepEqual(hits('C++ [x].* (y)', '[x].* (y)', {}), ['[x].* (y)']);
assert.deepEqual(hits('a  long\nphrase', 'a long phrase'), ['a  long\nphrase']);
assert.throws(() => literalPattern('  '));
let active = true;
const held = {
  load: async () => {
    active = false;
  },
};
await scanBook(
  held,
  [{ url: 'file' }],
  literalPattern('test'),
  () => active,
  () => assert.fail('Published obsolete search results')
);
let last;
await scanBook(
  {
    load: async () => {
      throw Error('unreadable');
    },
  },
  [{ url: 'one' }],
  literalPattern('test'),
  () => true,
  batch => (last = batch)
);
assert.equal(last.skipped, 1);
console.log('PASS literal search, word boundaries, cancellation and unreadable sections');
