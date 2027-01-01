import { loadZip } from './formats.js';
import { checkArchive } from '../storage/archive.js';

export const audioFormat = format => ['mp3', 'm4b'].includes(format);
export const fixedFormat = format => ['pdf', 'cbz'].includes(format);
export const fileType = book => fixedFormat(book.format) || audioFormat(book.format) ? book.format : 'epub';
export const formatLabel = book => book.sourceUrl ? 'Web' :
  book.format === 'md' ? 'Markdown' : (book.format || 'epub').toUpperCase();

export async function comicPages(data) {
  const Zip = await loadZip();
  const zip = await Zip.loadAsync(data);
  checkArchive(zip, 'comic');
  const pages = Object.values(zip.files).filter(file => !file.dir &&
    !/(^|\/)(?:\.|__MACOSX)/i.test(file.name) && /\.(jpe?g|webp|gif|png)$/i.test(file.name));
  if (!pages.length) throw Error('This CBZ has no supported comic images.');
  const order = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
  return pages.sort((a, b) => order.compare(a.name, b.name));
}
