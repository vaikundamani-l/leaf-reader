const assert = require('node:assert/strict');

// Use a real wrapping layout, including an image with a different aspect
// ratio from its box. The document and all paints stay in this test tab.
module.exports = async function checkPrint(evaluate) {
  const result = await evaluate(`(async () => {
    const { capturePrint } = await import('./src/reader/leaf-print.js');
    const mount = document.createElement('div');
    const frame = document.createElement('iframe');
    frame.style.cssText = 'display:block;width:180px;height:600px;border:0';
    mount.append(frame);
    document.body.append(mount);
    const original = CanvasRenderingContext2D.prototype.fillText;
    try {
      const doc = frame.contentDocument;
      doc.body.style.cssText = 'margin:0;font:16px/24px serif;overflow-wrap:anywhere';
      const image = doc.createElement('img');
      image.style.cssText = 'display:block;width:100px;height:100px;object-fit:contain';
      image.src = 'data:image/svg+xml,' + encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="20"><rect width="100" height="20"/></svg>');
      doc.body.append(image);
      await image.decode();
      const word = 'புத்தகத்தை'.repeat(12);
      doc.body.append(word);
      const pieces = [];
      CanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
        pieces.push(text);
        return original.call(this, text, ...args);
      };
      const { ink } = capturePrint(mount, 1, 180, 600, 1);
      const alpha = y => ink.getContext('2d').getImageData(50, y, 1, 1).data[3];
      const segments = new Intl.Segmenter('ta').segment(word);
      let end = 0;
      return {
        wrapped: pieces.length > 1,
        complete: pieces.join('') === word,
        intact: pieces.every(piece => {
          end += piece.length;
          return end === word.length || segments.containing(end).index === end;
        }),
        illustration: [alpha(10), alpha(50), alpha(90)],
      };
    } finally {
      CanvasRenderingContext2D.prototype.fillText = original;
      mount.remove();
    }
  })()`);
  assert.deepEqual(result, { wrapped: true, complete: true, intact: true, illustration: [0,255,0] });
  console.log('PASS wrapped Tamil graphemes and contained illustrations on moving leaves');
};
