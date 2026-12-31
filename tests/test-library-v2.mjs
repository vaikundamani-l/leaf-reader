import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import vm from 'node:vm';
import {chapterAt} from '../js/book-navigation.js';
import {literalPattern, scanBook} from '../js/book-search.js';
import {collectionGroups, collectionChanges} from '../js/collections.js';
import {featuredBooks} from '../js/shelf.js';

const books = [
  {id:'a', collection:'A'},
  {id:'b', collection:'A', later:true},
  {id:'c', collection:'B', opened:1},
  {id:'d', opened:4, completed:true},
  {id:'e', opened:2}
];
assert.deepEqual(featuredBooks(books).map(b => b.id), ['e','c','b','a']);
assert.deepEqual(collectionGroups(books).map(([key, rows]) => [key, rows.length]), [['A',2],['B',1]]);
assert.deepEqual(collectionChanges(books, 'A', 'Renamed', new Set(['a','c'])),
  [[books[0], 'Renamed'],[books[1], ''],[books[2], 'Renamed']]);
assert.deepEqual(collectionChanges(books, 'A', '', new Set()), [[books[0],''],[books[1],'']]);
assert.equal(books[0].collection, 'A', 'Previewing changes cannot modify books');
console.log('PASS reading order and non-destructive collection edits');

const chapters = [{cfi:6}, {cfi:3,label:'first'}, {cfi:8}, {cfi:3,label:'second'}];
const book = {leafChapterPositions:chapters};
const compare = (a,b) => a-b;
assert.equal(chapterAt(book, 0, compare), null);
assert.equal(chapterAt(book, 3, compare).label, 'second');
assert.equal(chapterAt(book, 7, compare).cfi, 6);
assert.equal(chapterAt(book, 100, compare).cfi, 8);
assert.deepEqual(chapters.map(chapter => chapter.cfi), [6,3,8,3]);
console.log('PASS chapter lookup with duplicate and out-of-order positions');

const hits = (text, phrase, options = {wholeWord:true}) => Array.from(text.matchAll(literalPattern(phrase,options)), m => m[0]);
assert.deepEqual(hits('சட்டம் சட்டங்கள் சட்டம்.', 'சட்டம்'), ['சட்டம்','சட்டம்']);
assert.deepEqual(hits('மணி மண்', 'ண'), []);
assert.deepEqual(hits('Leaf LEAF leaflet', 'leaf'), ['Leaf','LEAF']);
assert.deepEqual(hits('Leaf LEAF leaflet', 'Leaf', {matchCase:true}), ['Leaf']);
assert.deepEqual(hits('C++ [x].* (y)', '[x].* (y)', {}), ['[x].* (y)']);
assert.deepEqual(hits('a  long\nphrase', 'a long phrase'), ['a  long\nphrase']);
assert.throws(() => literalPattern('  '));
let active = true;
const held = {load:async () => {active = false;}};
await scanBook(held,[{url:'file'}], literalPattern('test'), () => active, () => assert.fail('Published obsolete search results'));
let last;
await scanBook({load:async () => { throw Error('unreadable'); }}, [{url:'one'}], literalPattern('test'), () => true, batch => last = batch);
assert.equal(last.skipped, 1);
console.log('PASS literal search, word boundaries, cancellation and unreadable sections');

const events = {};
const cache = new Map();
const scope = 'https://example.test/leaf-reader/';
const self = {registration:{scope},location:{origin:'https://example.test'},addEventListener:(name,fn)=>events[name]=fn,skipWaiting(){}};
const caches = {open:async()=>({
  addAll:async requests => {
    for (const {url} of requests) {
      assert.ok(url.startsWith(scope));
      const path = url.slice(scope.length) || 'index.html';
      assert.ok(existsSync(new URL('../'+path, import.meta.url)), 'Missing asset ' + path);
      cache.set(url,path);
    }
  },
  match:async request=>cache.get(request.url)
})};
vm.runInNewContext(readFileSync(new URL('../sw.js',import.meta.url),'utf8'), {self,caches,URL,Request});
let install;
events.install({waitUntil:job=>install=job});
await install;
for (const path of ['js/app.js','js/collections.js','js/shelf.js','js/book-search.js','js/ui.js','css/shelf.css','css/jackets.webp','css/lake.webp']) {
  let response;
  events.fetch({request:{url:scope + path,method:'GET'},respondWith:job=>response=job});
  assert.equal(await response, path, 'Should serve offline from a subdirectory');
}
for (const url of ['https://example.test/other/page.html',scope+'library/other.epub']) {
  events.fetch({request:{url,method:'GET'},respondWith:()=>assert.fail('Should bypass cache for '+url)});
}
console.log('PASS service worker install, offline shell and EPUB cache boundaries');
