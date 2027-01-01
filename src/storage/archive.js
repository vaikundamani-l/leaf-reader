export function validateZipEntryPath(name) {
  return !(name.includes('..') || name.startsWith('/') || name.startsWith('\\'));
}

export const archiveBytes = 350 * 1024 * 1024;
export const archiveEntries = 15000;

export function checkArchive(zip, label) {
  const files = Object.values(zip.files);
  const unpacked = files.reduce((n, f) => n + (f._data?.uncompressedSize || 0), 0);
  if (unpacked > archiveBytes || files.length > archiveEntries) {
    throw Error('This ' + label + ' exceeds safe archive limits.');
  }
  for (const name of Object.keys(zip.files)) {
    if (!validateZipEntryPath(name)) throw Error(label + ' contains unsafe file paths.');
  }
}
