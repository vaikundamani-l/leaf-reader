import { audioFormat } from '../shared/media.js';
import { createPlayer } from './player.js';
import { createPages } from './pages.js';

export function createMedia(options) {
  return audioFormat(options.book.format) ? createPlayer(options) : createPages(options);
}
