// Auto-discovers all authored volume packs matching `./volume*.js`
// Priority: individual `src/story/chapters/chapter*.js` overrides volume entries.

const rawVolumes = import.meta.glob('./volume*.js', { eager: true });

export const VOLUME_CHAPTERS = new Map();
export const VOLUMES_META = new Map();

VOLUMES_META.set(1, 'Volume I: The Estate of Hidden Glass');

for (const mod of Object.values(rawVolumes)) {
  const vol = mod?.default;
  if (!vol || typeof vol.volumeNumber !== 'number' || !Array.isArray(vol.chapters)) {
    continue;
  }

  const volumeNumber = vol.volumeNumber;
  const volumeTitle = vol.volumeTitle || `Volume ${volumeNumber}`;
  VOLUMES_META.set(volumeNumber, volumeTitle);

  for (const ch of vol.chapters) {
    if (
      ch &&
      typeof ch.chapterNumber === 'number' &&
      Number.isFinite(ch.chapterNumber) &&
      ch.chapterNumber >= 1 &&
      Array.isArray(ch.entries)
    ) {
      VOLUME_CHAPTERS.set(ch.chapterNumber, {
        ...ch,
        volumeNumber,
        volumeTitle
      });
    }
  }
}

export function getVolumeTitleByNumber(volumeNumber) {
  return VOLUMES_META.get(volumeNumber) || `Volume ${volumeNumber}: Endless Chronicles`;
}
