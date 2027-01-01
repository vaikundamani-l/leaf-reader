import { extractArticle, xml } from '../web/article.js';
import { articleBook } from '../web/book.js';
import { requestPage } from '../web/fetch.js';

export const picture = /\.(?:png|jpe?g|webp|gif)$/i;
const typeOf = name => 'image/' + name.split('.').pop().toLowerCase().replace('jpg', 'jpeg');

function plain(text, title) {
  const sections = [];
  let body = '<h1>' + xml(title) + '</h1>';
  function flush() {
    const n = sections.length + 1;
    sections.push({ name: 'part' + n, label: n === 1 ? xml(title) : 'Part ' + n, body });
    body = '';
  }
  for (const block of text.split(/\n\s*\n/)) {
    if (body.length > 32000) flush();
    body += '<p>' + xml(block).replace(/\n/g, '<br/>') + '</p>';
  }
  flush();
  return { title, sections, language: /[\u0b80-\u0bff]/.test(text) ? 'ta' : 'en',
    images: [], links: new Map(), fragments: [] };
}

async function imageFile(image, files, online, signal) {
  if (image.url) return online ? requestPage({ url: image.url, image: true }, signal) : null;
  const embedded = /^data:(image\/(?:png|jpeg|webp|gif));base64,([a-z0-9+/=\s]+)$/i.exec(image.src);
  if (embedded && embedded[2].length <= 4000000) {
    return { type: embedded[1].toLowerCase(), bytes: Uint8Array.from(atob(embedded[2]), c => c.charCodeAt(0)).buffer };
  }
  const name = decodeURIComponent(image.src.split(/[?#]/)[0].split('/').pop());
  const file = files.find(item => item.name === name && picture.test(name));
  if (!file || file.size > 4000000) return null;
  return { type: typeOf(name), bytes: await file.arrayBuffer() };
}

export async function convertDocument(data, format, title, files, online) {
  if (data.byteLength > 10000000) throw Error('Choose a text document under 10 MB.');
  const bytes = new Uint8Array(data);
  const encoding = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le' :
    bytes[0] === 254 && bytes[1] === 255 ? 'utf-16be' : 'utf-8';
  const text = new TextDecoder(encoding).decode(data).replace(/\r\n?/g, '\n').trim();
  if (!text || text.includes('\0')) throw Error('Choose a non-empty UTF-8 or UTF-16 document.');
  let article;
  if (format === 'txt') article = plain(text, title);
  else {
    let html = text;
    if (format === 'md') {
      const { marked } = await import(new URL('../../vendor/formats/marked.js', import.meta.url).href);
      html = marked.parse(text, { gfm: true });
    }
    article = extractArticle(html, undefined, title);
    article.localImage = (image, signal) => imageFile(image, files, online, signal);
  }
  const result = await articleBook(article, true, new AbortController().signal);
  result.book.category = 'Documents';
  result.book.format = format;
  return result;
}
