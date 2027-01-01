import { publicUrl } from './fetch.js';

const text = node => (node?.textContent || '').replace(/\s+/g, ' ').trim();
const allowed = new Set('p div br blockquote em strong b i code pre ul ol li h2 h3 h4 h5 h6 figure figcaption hr sub sup table thead tbody tfoot tr th td caption del kbd samp'.split(' '));
export function xml(value) {
  return value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/&/g, '&amp;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Parse in an inert template. Neither publisher elements nor their attributes
// ever enter the reader DOM. Emit only known XHTML and validated links.
export function extractArticle(html, source, localTitle) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const doc = template.content;
  if (doc.querySelectorAll('*').length > 45000) throw Error('Page has too many elements.');
  for (const node of doc.querySelectorAll(
    'script,style,noscript,template,iframe,form,button,object,embed,svg,math,canvas,input,textarea,select,' +
    '[hidden],[aria-hidden=true],.ads,.advertisement,.share-this,.comment-form,.comments,.cookie-banner,.social-share'
  )) node.remove();
  const main = doc.querySelector('.main-content, [itemprop=articleBody], .post-body, .entry-content') ||
    (doc.querySelectorAll('article').length === 1 && doc.querySelector('article')) ||
    doc.querySelector('main,[role=main]') || doc;
  const title = (text(main.querySelector('h1')) || text(doc.querySelector('h1')) ||
    text(doc.querySelector('title')) || localTitle || new URL(source).hostname).slice(0, 240);
  const links = new Map();
  for (const anchor of doc.querySelectorAll('a[href]')) {
    if (!source) break;
    if (anchor.closest('footer,.fb-page,.widget-box') || anchor.getAttribute('href').startsWith('#')) continue;
    const href = publicUrl(anchor.getAttribute('href'), source);
    const label = text(anchor) || anchor.querySelector('img')?.getAttribute('alt')?.trim();
    if (!href || !label || href === source || links.has(href) || links.size >= 180) continue;
    if (new URL(href).origin !== new URL(source).origin && !main.contains(anchor)) continue;
    if (/\/(share|sharer|intent\/tweet)([/?._]|$)/i.test(href)) continue;
    links.set(href, label.slice(0, 180));
  }
  const images = [];
  const fragments = [];
  let characters = 0;
  function visit(node, depth) {
    if (depth > 64) return;
    if (node.nodeType === Node.TEXT_NODE) {
      characters += node.data.trim().length;
      fragments.push(xml(node.data));
      return;
    }
    const tag = node.localName;
    if (!tag || ['aside','nav','footer','title','head'].includes(tag) ||
        (tag === 'h1' && text(node) === title) ||
        node.matches('.prv-next, .breadcrumb, .related-posts, .post-navigation')) return;
    if (tag === 'img') {
      const src = node.getAttribute('data-src') || node.getAttribute('src');
      const url = publicUrl(src, source);
      const alt = node.getAttribute('alt')?.trim().slice(0, 180) || '';
      if ((url || (localTitle && src)) && images.length < 20 && node.width !== 1 && node.height !== 1) {
        const image = { url, alt, src };
        images.push(image);
        fragments.push(image);
      } else if (alt) fragments.push(xml(alt));
      return;
    }
    if (tag === 'br' || tag === 'hr') {
      fragments.push('<' + tag + '/>');
      return;
    }
    const href = tag === 'a' && publicUrl(node.getAttribute('href'), source);
    const out = href && href !== source ? 'a' : allowed.has(tag) ? tag : tag === 'h1' ? 'h2' : null;
    if (out) fragments.push(out === 'a' ? '<a href="' + xml(href) + '">' : '<' + out + '>');
    for (const child of node.childNodes) visit(child, depth + 1);
    if (out) fragments.push('</' + out + '>');
  }
  for (const child of main.childNodes) visit(child, 0);
  if (characters < (localTitle ? 1 : 25) && !links.size && !images.length && !(localTitle && text(main.querySelector('h1')))) throw Error('No readable text or story links found. Try a saved HTML file.');
  return { title, source, fragments, links, images,
    language: /[\u0b80-\u0bff]/.test(title + text(main).slice(0, 500)) ? 'ta' : 'en' };
}
