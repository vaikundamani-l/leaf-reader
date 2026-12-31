import { get } from './database.js';

export async function fetchCatalogue(b, request = fetch) {
  let response;
  try {
    response = await request('library/' + b.path);
  } catch {
    throw Error('Connect to the internet or choose a book from Offline.');
  }
  if (response.ok === false) throw Error('This book could not be downloaded. Try again later.');
  return response.arrayBuffer();
}

export async function bookBytes(b, downloads, read = get, request = fetch) {
  if (!b.demo) return read(b.id);
  if (b.id && downloads.has(b.id)) {
    const bytes = await read('offline:' + b.id);
    if (bytes) return bytes;
    downloads.delete(b.id);
  }
  return fetchCatalogue(b, request);
}
