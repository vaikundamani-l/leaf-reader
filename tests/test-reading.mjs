import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {dayKey, duration, languageOf, markdown, periods, readingHistory, searchFor, shelfBooks} from '../js/reading.js';

const books = [
  {id:'first', title:'தமிழ் மொழி', author:'Reader', category:'Study', language:'ta-IN', demo:true, later:true},
  {id:'second', title:'Café', author:'Lee', collection:'Work', demo:true, opened:9, completed:true},
  {id:'third', title:'Library', language:'en-GB', opened:11}
];
function ids(state, saved = []) {
  return shelfBooks(books, {query:'', ...state}, new Set(saved)).map(b => b.id);
}
assert.equal(languageOf(books[0]), 'ta');
assert.equal(languageOf(books[1]), 'en');
assert.equal(languageOf(books[2]), 'en');
assert.deepEqual(ids({language:'ta', query:'  reader  தமிழ்  ', status:'unread'}), ['first']);
assert.deepEqual(ids({filter:'later'}), ['first']);
assert.deepEqual(ids({filter:'offline'}), ['third']);
assert.deepEqual(ids({filter:'offline'}, ['first']), ['first','third']);
assert.deepEqual(ids({filter:'own', language:'ta'}), []);
assert.deepEqual(ids({view:'reading'}), ['third']);
assert.deepEqual(ids({status:'finished', query:'work cafe\u0301'}), ['second']);
assert.deepEqual(ids({sort:'opened'}), ['third','second','first']);
assert.deepEqual(ids({category:'Study', filter:'demo'}), ['first']);
assert.deepEqual(ids({collection:'Work', view:'favorites'}), []);
books[1].collection = 'Study group';
assert.deepEqual(ids({query:'work'}), []);
assert.deepEqual(ids({query:'group'}), ['second']);
books[1].title = 'Coffee';
assert.deepEqual(ids({query:'café'}), []);
assert.deepEqual(ids({query:'coffee'}), ['second']);
assert.equal(searchFor('hello தமிழ்')(['தமிழ்','Hello']), true);
assert.ok(!markdown([{type:'note',text:'<b>\n# heading',note:'[url](path)'}], () => 'Book', false).includes('<b>'));
assert.match(markdown([{word:'மணி',definition:'bell'}], () => 'Book', true), /மணி/);
console.log('PASS shelf, language and offline filters, multilingual search and notebook export');

const now = new Date(2026, 2, 10, 23, 59);
const sessions = [
  {day:'2026-03-08', seconds:75, bookId:'a'},
  {day:'2026-03-09', seconds:35, bookId:'a'},
  {day:'2026-03-09', seconds:25, bookId:'b'},
  {day:'2026-03-10', seconds:13, bookId:'b'},
  {day:'2026-03-12', seconds:100},
  {day:'2021-02-10', seconds:120, bookId:'a'},
  {day:'2026-03-10', seconds:-300}
];
const history = readingHistory(sessions, now);
assert.equal(history.streak, 2);
assert.equal(history.total, 268);
assert.equal(history.today, 13);
assert.equal(history.perBook.get('a'), 230);
assert.equal(readingHistory([...sessions,{day:dayKey(now),seconds:47}], now).streak, 3);
assert.equal(readingHistory([], now).streak, 0);
const daily = periods(history.days, 'daily', now);
assert.equal(daily.length, 14);
assert.deepEqual(daily[0], ['2026-02-25', 0]);
assert.deepEqual(periods(history.days, 'weekly', now).at(-1), ['2026-03-08', 148]);
assert.deepEqual(periods(history.days, 'monthly', new Date(2026,2,31))[0], ['2025-10', 0]);
assert.deepEqual(periods(history.days, 'monthly', now).at(-1), ['2026-03', 148]);
assert.equal(duration(3650),'1h 0m');
console.log('PASS real calendar windows, daily aggregation, streaks and per-book totals');

const source = readFileSync(new URL('../js/app.js', import.meta.url),'utf8');
const start = new Date(2026,11,31,23,59,55).getTime();
const clock = {dayKey, lastReadingTick:start, activity:start, current:{id:'book'}, sessions:[], uid:()=>1, save:()=>{}};
vm.runInNewContext(source.slice(source.indexOf('function flushReading('),source.indexOf('function syncReading(')),clock);
clock.flushReading(start + 8000);
clock.flushReading(start + 300000);
assert.deepEqual(clock.sessions.map(s=>[s.day,s.seconds]), [['2026-12-31',5],['2027-01-01',115]]);
const store = {downloads:new Set(['book']), get:async key=>key, fetch:async()=>{throw Error('offline')}};
vm.runInNewContext(source.slice(source.indexOf('async function fetchCatalogue('),source.indexOf('async function openBook(')),store);
assert.equal(await store.bookBytes({id:'book',demo:true}), 'offline:book');
assert.equal(await store.bookBytes({id:'import'}), 'import');
await assert.rejects(store.bookBytes({id:'other',demo:true}), /Connect/);
console.log('PASS foreground idle cap, midnight splitting and downloaded books without network');
