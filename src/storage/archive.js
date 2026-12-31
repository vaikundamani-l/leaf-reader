export function validateZipEntryPath(name) {
  return !(name.includes('..') || name.startsWith('/') || name.startsWith('\\'));
}

export function checkArchive(zip, label) {
  const files = Object.values(zip.files);
  const unpacked = files.reduce((n, f) => n + (f._data?.uncompressedSize || 0), 0);
  if (unpacked > 350 * 1024 * 1024 || files.length > 15000) {
    throw Error('This ' + label + ' exceeds safe archive limits.');
  }
  for (const name of Object.keys(zip.files)) {
    if (!validateZipEntryPath(name)) throw Error(label + ' contains unsafe file paths.');
  }
}
