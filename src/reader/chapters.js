import { chapterAt } from './navigation.js';

export function getFlatToc(items = [], depth = 0, flat = []) {
  for (const item of items) {
    flat.push({ ...item, depth });
    if (item.subitems && item.subitems.length) getFlatToc(item.subitems, depth + 1, flat);
  }
  return flat;
}

export function getTocWithPages(bookInstance, nav) {
  if (bookInstance.leafPageRanges) return bookInstance.leafPageRanges;
  const positions = new Map(bookInstance.leafChapterPositions?.map(item => [item.href, item]));
  const flat = getFlatToc(nav?.toc || []);
  if (!flat.length) return [];
  const hasLocations = Boolean(bookInstance?.locations?.length());
  const totalPages = hasLocations ? bookInstance.locations.length() : bookInstance?.spine?.length || 1;
  for (const entry of flat) {
    const sec = bookInstance?.spine?.get(entry.href);
    entry.spineIndex = sec ? sec.index : -1;
    entry.startLoc = null;
    if (hasLocations && sec) {
      const posItem = positions.get(entry.href);
      const cfi = posItem?.cfi || (!entry.href.includes('#') ? `epubcfi(${sec.cfiBase}!/4/2/1:0)` : null);
      if (cfi) {
        try {
          const loc = bookInstance.locations.locationFromCfi(cfi);
          if (loc >= 0) entry.startLoc = loc;
        } catch {}
      }
    }
  }
  for (let i = 0; i < flat.length; i++) {
    const curr = flat[i];
    if (hasLocations && curr.startLoc !== null) {
      let next;
      for (let j = i + 1; j < flat.length; j++) {
        if (flat[j].startLoc > curr.startLoc) {
          next = flat[j];
          break;
        }
      }
      const startPage = curr.startLoc + 1;
      let endPage = next && next.startLoc !== null ? next.startLoc : totalPages;
      if (endPage < startPage) endPage = startPage;
      curr.startPage = startPage;
      curr.endPage = endPage;
      curr.pageRange = startPage === endPage ? `p. ${startPage}` : `pp. ${startPage}–${endPage}`;
    } else if (curr.spineIndex >= 0) {
      let next;
      for (let j = i + 1; j < flat.length; j++) {
        if (flat[j].spineIndex > curr.spineIndex) {
          next = flat[j];
          break;
        }
      }
      const startSec = curr.spineIndex + 1;
      const endSec = next && next.spineIndex >= 0 ? next.spineIndex : totalPages;
      curr.startPage = startSec;
      curr.endPage = Math.max(startSec, endSec);
      curr.pageRange = startSec === endSec ? `p. ${startSec}` : `pp. ${startSec}–${endSec}`;
    } else {
      curr.pageRange = '';
    }
  }
  if (bookInstance.leafLocationsReady && bookInstance.leafChapterPositions) bookInstance.leafPageRanges = flat;
  return flat;
}

export function getActiveChapter(bookInstance, nav, loc) {
  if (!nav?.toc?.length) return null;
  if (loc?.start?.cfi && bookInstance?.leafChapterPositions?.length) {
    try {
      const cfi = new ePub.CFI();
      const nearest = chapterAt(bookInstance, loc.end?.cfi || loc.start.cfi, (a, b) => cfi.compare(a, b));
      if (nearest) return nearest;
    } catch {
      /* Fall back to spine order for a malformed chapter address. */
    }
  }
  const flat = getFlatToc(nav.toc);
  const spineIdx = loc?.start?.index ?? -1;
  const currentLoc =
    bookInstance?.leafLocationsReady && loc?.start?.cfi
      ? bookInstance.locations.locationFromCfi(loc.start.cfi)
      : null;
  if (currentLoc !== null && currentLoc >= 0) {
    let active = null;
    for (const item of flat) {
      const sec = bookInstance.spine?.get(item.href);
      if (sec && !item.href.includes('#')) {
        const locStart = bookInstance.locations.locationFromCfi(`epubcfi(${sec.cfiBase}!/4/2/1:0)`);
        if (locStart >= 0 && locStart <= currentLoc) active = item;
      }
    }
    if (active) return active;
  }
  if (spineIdx >= 0) {
    let active = null;
    for (const item of flat) {
      const sec = bookInstance.spine?.get(item.href);
      if (
        sec &&
        sec.index <= spineIdx &&
        (!active || (bookInstance.spine?.get(active.href)?.index ?? -1) < sec.index)
      ) {
        active = item;
      }
    }
    if (active) return active;
  }
  return flat[0] || null;
}
