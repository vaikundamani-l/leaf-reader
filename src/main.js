import { start } from './app/runtime.js';
import { $, el } from './shared/dom.js';

try {
  await start();
} catch (error) {
  console.error(error);
  $('#content')?.replaceChildren(
    el('h1', 'Leaf Reader could not start.'),
    el('p', 'Check that browser storage is available and reload the reader.')
  );
}
