// epub.js owns one archive per book. Its destroy() revokes archive paths
// instead of the blob URLs they point to. Rewritten stylesheets have a
// separate URL, so include both sets before destroy() clears the references.
export function disposeEpub(book) {
  if (!book) return;
  const urls = new Set([
    ...Object.values(book.archive?.urlCache || {}),
    ...(book.resources?.replacementUrls || []),
  ]);
  try {
    book.destroy();
  } finally {
    for (const url of urls) {
      if (typeof url === 'string' && url.startsWith('blob:')) URL.revokeObjectURL(url);
    }
  }
}

// Delay illustrations until epub.js serializes the section that uses them.
// Keep the built-in path for small books, unusual paths, and any stylesheet
// that could reference an image. Fonts and CSS must be ready before layout.
async function lazyImages(book) {
  const { resources, archive } = book;
  if (!archive || book.spine.length < 2 || !resources?.relativeTo || !resources.replaceCss) return;
  const images = new Set();
  resources.urls.forEach((path, index) => {
    if (/^[\w./-]+\.(png|jpe?g|webp|gif)$/i.test(path)) images.add(index);
  });
  if (images.size < 4) return;
  for (const path of resources.cssUrls) {
    const css = await archive.getText(book.resolve(path));
    if (!css || /\.(png|jpe?g|webp|gif)/i.test(css) || css.includes('\\')) return;
  }
  return images;
}

export function deferIllustrations(book) {
  if (!book.replacements) return;
  const original = book.replacements.bind(book);
  // A per-instance adapter leaves other open books and the vendor file alone.
  book.replacements = async () => {
    const images = await lazyImages(book).catch(() => null);
    if (!images) return original();
    const { resources, spine } = book;
    const pending = new Map();
    const replacements = resources.replacementUrls;
    function load(index) {
      if (pending.has(index)) return pending.get(index);
      const url = book.resolve(resources.urls[index]);
      const job = resources.createUrl(url).then(value => {
        if (book.resources !== resources) {
          if (value.startsWith('blob:')) URL.revokeObjectURL(value);
          return;
        }
        replacements[index] = value;
      }).catch(() => {
        // Keep a broken asset from shifting every subsequent replacement.
        replacements[index] = '';
      });
      pending.set(index, job);
      return job;
    }
    await Promise.all(resources.urls.map((_, i) => images.has(i) ? undefined : load(i)));
    await resources.replaceCss();
    spine.hooks.serialize.register(async (markup, section) => {
      const paths = resources.relativeTo(section.url);
      const jobs = [];
      for (const index of images) {
        if (paths[index] && markup.includes(paths[index])) jobs.push(load(index));
      }
      await Promise.all(jobs);
      if (book.resources === resources) section.output = resources.substitute(markup, section.url);
    });
  };
}
