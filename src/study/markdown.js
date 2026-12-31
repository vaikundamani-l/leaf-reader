// Preserve user text as plain Markdown content, including multiline notes.
export function markdown(items, titleFor, words) {
  const escape = value =>
    String(value ?? '')
      .replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
      .replace(/([\\`*_{}[\]()#+.!|~-])/g, '\\$1');
  const heading = value => escape(value).replace(/[\r\n]+/g, ' ');
  const quote = value => '> ' + escape(value).replace(/\r\n?|\n/g, '\n> ');
  return (
    '# Leaf Reader — ' +
    (words ? 'Vocabulary' : 'Reading notes') +
    '\n\n' +
    items
      .map(
        a =>
          '## ' +
          heading(words ? a.word : titleFor(a)) +
          '\n\n' +
          heading(words ? titleFor(a) : a.type) +
          '\n\n' +
          quote(words ? a.definition : a.text) +
          (a.note ? '\n\n' + quote(a.note) : '')
      )
      .join('\n\n') +
    '\n'
  );
}
