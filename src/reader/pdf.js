// The worker and fonts are local assets in the offline shell.
export async function loadPdf(bytes) {
  const base = new URL('../../vendor/formats/', import.meta.url);
  const pdfjs = await import(new URL('pdf.js', base).href);
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.js', base).href;
  return pdfjs.getDocument({
    data: new Uint8Array(bytes), isEvalSupported: false, useWasm: false,
    standardFontDataUrl: new URL('standard_fonts/', base).href,
    maxImageSize: 32000000,
  });
}

export const normalize = text => text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');

export async function pageMatches(page, query) {
  const { items } = await page.getTextContent();
  const parts = [];
  let text = '';
  for (const item of items) {
    if (typeof item.str !== 'string') continue;
    const start = text.length;
    const value = normalize(item.str);
    text += text.endsWith(' ') ? value.trimStart() : value;
    parts.push({ start, end: text.length, item });
    if (item.hasEOL && !text.endsWith(' ')) text += ' ';
  }
  const index = text.indexOf(query);
  return index < 0 ? null : {
    excerpt: text.slice(Math.max(0, index - 34), index + query.length + 52),
    items: parts.filter(part => part.end > index && part.start < index + query.length).map(part => part.item),
  };
}

// Mark matching text runs, accounting for page rotation and crop offsets.
export function markResults(ctx, viewport, items) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,186,12,.36)';
  for (const item of items) {
    const [a, b, , , x, y] = item.transform;
    const angle = Math.atan2(b, a);
    const [x0, y0] = viewport.convertToViewportPoint(x, y);
    const [x1, y1] = viewport.convertToViewportPoint(x + Math.cos(angle), y + Math.sin(angle));
    ctx.save();
    ctx.translate(x0, y0);
    ctx.rotate(Math.atan2(y1 - y0, x1 - x0));
    const height = item.height * viewport.scale;
    ctx.fillRect(0, -height * .88, item.width * viewport.scale, height * 1.08);
    ctx.restore();
  }
  ctx.restore();
}
