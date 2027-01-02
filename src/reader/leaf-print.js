// Disposable ink for the turning leaf. Read the laid-out glyph positions in
// the EPUB frame, never reinsert publisher markup or load additional URLs.
export function capturePrint(mount, side, width, height, scale) {
  const ink = document.createElement('canvas');
  ink.width = Math.ceil(2 * width * scale);
  ink.height = Math.ceil(height * scale);
  const ctx = ink.getContext('2d');
  if (!ctx) return null;
  ctx.scale(scale, scale);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const bounds = mount.getBoundingClientRect();
  const first = side > 0 ? 0 : width;
  const next = width - first;
  const runs = [0, 0, 0, 0];

  for (const frame of mount.querySelectorAll('iframe')) {
    const doc = frame.contentDocument;
    if (!doc?.body) continue;
    const origin = frame.getBoundingClientRect();
    const x = origin.left - bounds.left + first;
    const y = origin.top - bounds.top;
    const visible = r => r.right + x > 0 && r.left + x < width * 2 && r.bottom + y > 0 && r.top + y < height;
    const record = r => {
      const index = Math.floor((r.left + x + r.width / 2) * 2 / width);
      if (index >= 0 && index < 4) runs[index]++;
    };
    const range = doc.createRange();
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === Node.TEXT_NODE) {
          return /\S/u.test(node.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
        }
        if (/^(script|style|noscript|template)$/i.test(node.localName)) return NodeFilter.FILTER_REJECT;
        if (node.localName === 'img') return NodeFilter.FILTER_ACCEPT;
        // Skip entire offscreen blocks. Inline ancestors may span columns.
        const box = node.getBoundingClientRect();
        if (box.width && box.height && !visible(box)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_SKIP;
      },
    });
    let node, budget = 2500;
    while (budget > 0 && (node = walker.nextNode())) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const box = node.getBoundingClientRect();
        if (node.complete && node.naturalWidth && node.naturalHeight && visible(box)) {
          const style = doc.defaultView.getComputedStyle(node);
          if (style.visibility !== 'visible' || style.opacity === '0') continue;
          let w = box.width, h = box.height;
          // Reader styles fit illustrations inside their boxes. Preserve that
          // aspect ratio and the empty margins when painting the reverse.
          if (style.objectFit === 'contain') {
            const fit = Math.min(w / node.naturalWidth, h / node.naturalHeight);
            w = node.naturalWidth * fit;
            h = node.naturalHeight * fit;
          }
          ctx.drawImage(node, box.left + x + (box.width - w) / 2, box.top + y + (box.height - h) / 2, w, h);
          record(box);
        }
        continue;
      }
      range.selectNodeContents(node);
      if (!visible(range.getBoundingClientRect())) continue;
      const style = doc.defaultView.getComputedStyle(node.parentElement);
      if (style.visibility !== 'visible' || style.opacity === '0') continue;
      ctx.font = style.fontStyle + ' ' + style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
      ctx.fillStyle = style.color;
      ctx.direction = style.direction;
      if ('letterSpacing' in ctx) ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
      // A UTF-16 midpoint can detach Tamil vowel signs or split a surrogate
      // pair. Only segment a node if an unspaced run actually needs to split.
      let segments;
      function boundary(start, end) {
        const middle = Math.floor((start + end) / 2);
        if (typeof Intl.Segmenter === 'function') {
          segments ??= new Intl.Segmenter().segment(node.data);
          const { index, segment } = segments.containing(middle);
          return index > start ? index : index + segment.length;
        }
        let cut = middle;
        while (cut < end && /[\p{M}\uDC00-\uDFFF]/u.test(node.data[cut])) cut++;
        return cut;
      }
      // Per-word ranges keep justification and the original line breaks. Split
      // long unspaced runs only when they wrap across lines or columns.
      function print(start, end) {
        if (budget-- <= 0) return;
        range.setStart(node, start);
        range.setEnd(node, end);
        const boxes = range.getClientRects();
        if (!boxes.length) return;
        if (boxes.length > 1 && end - start > 1) {
          const mid = boundary(start, end);
          if (mid < end) {
            print(start, mid);
            print(mid, end);
            return;
          }
        }
        const box = boxes[0];
        if (!box.width || !visible(box)) return;
        ctx.fillText(node.data.slice(start, end), box.left + x, box.top + y + box.height * .5, box.width + 1);
        record(box);
      }
      // Some books put a whole chapter in one text node. Skip distant
      // columns before spending the word budget on a range deep in the book.
      function words(start, end) {
        if (budget <= 0 || end <= start) return;
        if (end - start > 2048) {
          const middle = (start + end) >> 1;
          const space = node.data.slice(middle, middle + 128).search(/\s/u);
          const cut = space === -1 ? boundary(start, end) : middle + space;
          if (cut >= end) return print(start, end);
          for (const [a, b] of [[start, cut], [cut, end]]) {
            range.setStart(node, a);
            range.setEnd(node, b);
            if (visible(range.getBoundingClientRect())) words(a, b);
          }
          return;
        }
        for (const match of node.data.slice(start, end).matchAll(/\S+/gu)) {
          if (budget <= 0) break;
          print(start + match.index, start + match.index + match[0].length);
        }
      }
      words(0, node.length);
    }
  }
  return { ink, first, next, runs };
}
