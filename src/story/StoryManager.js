// Unified Story Facade: Individual Chapters > Volume Packs (Ch. 1–100) > Endless Chronicles (Ch. 101+)

import { AUTHORED_CHAPTERS } from './chapters/index.js';
import { VOLUME_CHAPTERS, VOLUMES_META } from './volumes/index.js';
import { EndlessChronicles } from './EndlessChronicles.js';
import { ENV_THEMES } from '../render/BackgroundManager.js';

export const CHAPTER_SIZE = 10;
export const VOLUME_SIZE = 10;
export const TOTAL_CAMPAIGN_CHAPTERS = 100;

const THEME_IMAGE_BY_ID = new Map(ENV_THEMES.map((t) => [t.id, t.image]));
const DEFAULT_BG_ID = ENV_THEMES[0]?.id || 'kitchen';
const DEFAULT_BG_IMAGE = ENV_THEMES[0]?.image || './backgrounds/bg_kitchen.jpg';

const normalizedCache = new Map();

function normalizeEntry(raw, fallbackStep) {
  if (Array.isArray(raw)) {
    return {
      step: fallbackStep,
      elixir: raw[0] || `Atelier Brew ${fallbackStep}`,
      entry: raw[1] || 'A quiet note settles into the margin of your journal.',
      nextTeaser: raw[2] || 'Another secret waits behind the next pour.'
    };
  }
  return {
    step: fallbackStep,
    elixir: raw?.elixir || `Atelier Brew ${fallbackStep}`,
    entry: raw?.entry || 'A quiet note settles into the margin of your journal.',
    nextTeaser: raw?.nextTeaser || 'Another secret waits behind the next pour.'
  };
}

function normalizeChapter(rawChapter, chapterNumber, isAuthored) {
  const bgId = THEME_IMAGE_BY_ID.has(rawChapter.backgroundId)
    ? rawChapter.backgroundId
    : DEFAULT_BG_ID;
  const bgImage = THEME_IMAGE_BY_ID.get(bgId) || DEFAULT_BG_IMAGE;

  const volumeNumber = rawChapter.volumeNumber || StoryManager.getVolumeNumberForChapter(chapterNumber);
  const volumeTitle =
    rawChapter.volumeTitle ||
    VOLUMES_META.get(volumeNumber) ||
    `Volume ${volumeNumber}: Endless Chronicles`;

  const entries = Array.from({ length: CHAPTER_SIZE }, (_, idx) => {
    const step = idx + 1;
    const found =
      (rawChapter.entries || []).find((e) => !Array.isArray(e) && e?.step === step) ||
      rawChapter.entries?.[idx];
    return normalizeEntry(found, step);
  });

  return {
    chapterNumber,
    volumeNumber,
    volumeTitle,
    isAuthored,
    title: rawChapter.title || `Chapter ${chapterNumber}`,
    location: rawChapter.location || `Chapter ${chapterNumber}`,
    summary: rawChapter.summary || '',
    backgroundId: bgId,
    backgroundImage: bgImage,
    keepsake: rawChapter.keepsake || {
      icon: '✨',
      name: `Chapter ${chapterNumber} Seal`,
      description: 'A keepsake earned by completing every level of this chapter.'
    },
    entries
  };
}

export class StoryManager {
  static get CHAPTER_SIZE() {
    return CHAPTER_SIZE;
  }

  static get VOLUME_SIZE() {
    return VOLUME_SIZE;
  }

  static get TOTAL_CAMPAIGN_CHAPTERS() {
    return TOTAL_CAMPAIGN_CHAPTERS;
  }

  static getChapterNumberForLevel(levelNum) {
    const lvl = Math.max(1, Math.floor(levelNum || 1));
    return Math.floor((lvl - 1) / CHAPTER_SIZE) + 1;
  }

  static getStepInChapter(levelNum) {
    const lvl = Math.max(1, Math.floor(levelNum || 1));
    return ((lvl - 1) % CHAPTER_SIZE) + 1;
  }

  static getLevelRangeForChapter(chapterNum) {
    const ch = Math.max(1, Math.floor(chapterNum || 1));
    const start = (ch - 1) * CHAPTER_SIZE + 1;
    return { start, end: start + CHAPTER_SIZE - 1 };
  }

  static getVolumeNumberForChapter(chapterNum) {
    const ch = Math.max(1, Math.floor(chapterNum || 1));
    return Math.floor((ch - 1) / VOLUME_SIZE) + 1;
  }

  static getChapterRangeForVolume(volumeNum) {
    const v = Math.max(1, Math.floor(volumeNum || 1));
    const start = (v - 1) * VOLUME_SIZE + 1;
    return { start, end: start + VOLUME_SIZE - 1 };
  }

  static getVolumeTitle(volumeNum) {
    const v = Math.max(1, Math.floor(volumeNum || 1));
    return VOLUMES_META.get(v) || `Volume ${v}: Endless Chronicles`;
  }

  static getChapter(chapterNum) {
    const ch = Math.max(1, Math.floor(chapterNum || 1));
    if (normalizedCache.has(ch)) {
      return normalizedCache.get(ch);
    }

    const override = AUTHORED_CHAPTERS.get(ch);
    const volumeCh = VOLUME_CHAPTERS.get(ch);

    let chapter;
    if (override) {
      chapter = normalizeChapter(override, ch, true);
    } else if (volumeCh) {
      chapter = normalizeChapter(volumeCh, ch, true);
    } else {
      chapter = normalizeChapter(EndlessChronicles.generateChapter(ch), ch, false);
    }

    normalizedCache.set(ch, chapter);
    return chapter;
  }

  static getChapterForLevel(levelNum) {
    return this.getChapter(this.getChapterNumberForLevel(levelNum));
  }

  static getEntryForLevel(levelNum) {
    const lvl = Math.max(1, Math.floor(levelNum || 1));
    const chapter = this.getChapterForLevel(lvl);
    const step = this.getStepInChapter(lvl);
    const entry = chapter.entries[step - 1];
    const isChapterFinale = step === CHAPTER_SIZE;
    const nextLevelNum = lvl < 1000 ? lvl + 1 : null;
    const nextChapterPreview = isChapterFinale && nextLevelNum
      ? this.getChapter(chapter.chapterNumber + 1)
      : null;

    return {
      chapter,
      entry,
      step,
      levelNum: lvl,
      isChapterFinale,
      nextLevelNum,
      nextChapterPreview
    };
  }

  static getChapterProgress(chapterNum, completedLevelsSet) {
    const { start } = this.getLevelRangeForChapter(chapterNum);
    const completedSteps = new Set();

    for (let step = 1; step <= CHAPTER_SIZE; step++) {
      if (completedLevelsSet && completedLevelsSet.has(start + step - 1)) {
        completedSteps.add(step);
      }
    }

    const completedCount = completedSteps.size;
    return {
      completedSteps,
      completedCount,
      totalSteps: CHAPTER_SIZE,
      isComplete: completedCount === CHAPTER_SIZE,
      percent: Math.round((completedCount / CHAPTER_SIZE) * 100)
    };
  }

  static getCollectedKeepsakes(completedLevelsSet, highestChapterNum) {
    const maxCh = Math.max(1, Math.floor(highestChapterNum || 1));
    const list = [];

    for (let ch = 1; ch <= maxCh; ch++) {
      const progress = this.getChapterProgress(ch, completedLevelsSet);
      if (progress.isComplete) {
        const chapter = this.getChapter(ch);
        list.push({
          chapterNumber: ch,
          title: chapter.title,
          keepsake: chapter.keepsake
        });
      }
    }

    return list;
  }
}
