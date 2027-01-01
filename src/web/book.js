import { loadZip } from '../shared/formats.js';
import { uid } from '../shared/id.js';
import { xml } from './article.js';
import { requestPage } from './fetch.js';

async function addImages(zip, article, signal) {
  const queue = [...article.images];
  let total = 0;
  const manifest = [];
  async function next() {
    while (queue.length && total < 8000000) {
      const image = queue.shift();
      const host = image.url && new URL(image.url).hostname;
      if (article.source && host !== new URL(article.source).hostname && !/^(?:[1-4]\.bp\.blogspot|blogger\.googleusercontent)\.com$/.test(host)) continue;
      try {
        const file = article.localImage ? await article.localImage(image, signal)
          : await requestPage({ url: image.url, image: true }, signal);
        if (!file || total + file.bytes.byteLength > 8000000) continue;
        total += file.bytes.byteLength;
        const id = 'picture' + manifest.length;
        image.path = id + '.' + file.type.split('/')[1];
        zip.file(image.path, file.bytes);
        manifest.push('<item id="' + id + '" href="' + image.path + '" media-type="' + file.type + '"/>');
      } catch { signal.throwIfAborted(); }
    }
  }
  await Promise.all([next(), next(), next(), next()]);
  return manifest.join('');
}

// Generate an ordinary local EPUB so bookmarks, offline, search, 3D and
// private storage use the same paths as an imported book.
export async function articleBook(article, images, signal) {
  const Zip = await loadZip();
  const zip = new Zip();
  const id = uid();
  const author = article.source ? new URL(article.source).hostname : 'Local document';
  const title = xml(article.title);
  zip.file('mimetype', 'application/epub+zip');
  zip.file('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  const pictures = images ? await addImages(zip, article, signal) : '';
  const content = article.fragments.map(part => {
    if (typeof part === 'string') return part;
    if (part.path) return '<img src="' + part.path + '" alt="' + xml(part.alt) + '"/>';
    if (!part.url) return xml(part.alt || 'Image unavailable');
    return '<a href="' + xml(part.url) + '">' + xml(part.alt || 'View illustration') + '</a>';
  }).join('');
  const chapters = article.sections || [{ name: 'read', label: article.source ? 'Article' : title, body:
    '<p><small>' + xml(author) + '</small></p><h1>' + title + '</h1>' + content }];
  if (article.links.size) {
    chapters[0].body += '<p><a href="explore.xhtml">Explore more stories and links</a></p>';
    const links = [...article.links].map(([url, name]) =>
      '<li><a href="' + xml(url) + '">' + xml(name) + '</a></li>').join('');
    chapters.push({ name: 'explore', label: 'Explore', body: '<h1>Explore</h1><p>' + xml(author) + '</p><ul>' + links + '</ul>' });
  }
  if (article.source) chapters[0].body += '<p><a href="' + xml(article.source) + '">Open original page</a></p>';
  function page(label, body) {
    return '<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="' + article.language + '"><head><title>' + label +
      '</title><style>body{overflow-wrap:anywhere}h1{font-size:1.35em;line-height:1.45;margin:.5em 0}' +
      (article.language === 'ta' ? 'h1,h2,h3{font-family:"Noto Sans Tamil",Latha,sans-serif;font-weight:500}' : '') +
      'pre,code{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.92em}pre{padding:.6em;background:#8881}' +
      'table{border-collapse:collapse;table-layout:fixed;width:100%;font-size:.9em}th,td{border:1px solid;padding:.35em;overflow-wrap:anywhere}' +
      'th{background:#8882}li{margin-bottom:1em}img{max-height:50vh;max-width:100%;display:block;margin:auto}</style></head><body>' + body + '</body></html>';
  }
  for (const chapter of chapters) zip.file(chapter.name + '.xhtml', page(chapter.label, chapter.body));
  const nav = chapters.map(c => '<li><a href="' + c.name + '.xhtml">' + c.label + '</a></li>').join('');
  zip.file('nav.xhtml', page('Contents', '<nav epub:type="toc"><ol>' + nav + '</ol></nav>'));
  const items = chapters.map(c => '<item id="' + c.name + '" href="' + c.name + '.xhtml" media-type="application/xhtml+xml"/>').join('');
  const spine = chapters.map(c => '<itemref idref="' + c.name + '"/>').join('');
  zip.file('book.opf', '<?xml version="1.0" encoding="utf-8"?><package version="3.0" unique-identifier="book-id" xmlns="http://www.idpf.org/2007/opf">' +
    '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">' + id + '</dc:identifier><dc:title>' +
    title + '</dc:title><dc:creator>' + xml(author) + '</dc:creator><dc:language>' + article.language +
    '</dc:language><meta property="dcterms:modified">' + new Date().toISOString().slice(0,19) + 'Z</meta></metadata>' +
    '<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>' +
    items + pictures + '</manifest><spine>' + spine + '</spine></package>');
  const bytes = await zip.generateAsync({ type: 'arraybuffer' });
  return { bytes, book: { id, title: article.title, author, language: article.language,
    sourceUrl: article.source, added: Date.now(), progress: 0, category: 'Web stories' } };
}
