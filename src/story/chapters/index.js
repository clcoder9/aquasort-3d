// Auto-discovers all authored chapters matching `./chapter*.js`
// Adding a new `chapter04.js` automatically registers it with zero code changes.

const rawModules = import.meta.glob('./chapter*.js', { eager: true });

const authoredMap = new Map();

for (const mod of Object.values(rawModules)) {
  const chapter = mod?.default;
  if (
    chapter &&
    typeof chapter.chapterNumber === 'number' &&
    Number.isFinite(chapter.chapterNumber) &&
    chapter.chapterNumber >= 1 &&
    Array.isArray(chapter.entries)
  ) {
    authoredMap.set(chapter.chapterNumber, chapter);
  }
}

export const AUTHORED_CHAPTERS = authoredMap;

export function getAuthoredChapterList() {
  return [...authoredMap.values()].sort((a, b) => a.chapterNumber - b.chapterNumber);
}
