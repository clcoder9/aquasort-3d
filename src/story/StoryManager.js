// Unified Story Facade: Individual Chapters > Volume Packs (Ch. 1–100) > Endless Chronicles (Ch. 101+)

import { AUTHORED_CHAPTERS } from './chapters/index.js';
import { VOLUME_CHAPTERS, VOLUMES_META } from './volumes/index.js';
import { EndlessChronicles } from './EndlessChronicles.js';
import { ENV_THEMES } from '../render/BackgroundManager.js';
import { i18n } from '../i18n/I18nManager.js';
import { VOLUME_TITLES_TH, CHAPTERS_TH } from './translations/th.js';

export const CHAPTER_SIZE = 10;
export const VOLUME_SIZE = 10;
export const TOTAL_CAMPAIGN_CHAPTERS = 100;

const THEME_IMAGE_BY_ID = new Map(ENV_THEMES.map((t) => [t.id, t.image]));
const DEFAULT_BG_ID = ENV_THEMES[0]?.id || 'kitchen';
const DEFAULT_BG_IMAGE = ENV_THEMES[0]?.image || './backgrounds/bg_kitchen.jpg';

const normalizedCache = new Map();

function normalizeEntry(raw, fallbackStep, lang = 'en') {
  const isTh = lang === 'th';
  const defaultElixir = isTh ? `โอสถอะเตอลิเยร์ ${fallbackStep}` : `Atelier Brew ${fallbackStep}`;
  const defaultEntry = isTh
    ? 'บันทึกเงียบงันถูกจารึกลงตรงขอบหน้าสมุดของคุณ'
    : 'A quiet note settles into the margin of your journal.';
  const defaultTeaser = isTh
    ? 'ความลับอีกอย่างรออยู่หลังการเทครั้งถัดไป'
    : 'Another secret waits behind the next pour.';

  if (Array.isArray(raw)) {
    return {
      step: fallbackStep,
      elixir: raw[0] || defaultElixir,
      entry: raw[1] || defaultEntry,
      nextTeaser: raw[2] || defaultTeaser
    };
  }
  return {
    step: fallbackStep,
    elixir: raw?.elixir || defaultElixir,
    entry: raw?.entry || defaultEntry,
    nextTeaser: raw?.nextTeaser || defaultTeaser
  };
}

function normalizeChapter(rawChapter, chapterNumber, isAuthored, lang = 'en', contentLang = lang) {
  const bgId = THEME_IMAGE_BY_ID.has(rawChapter.backgroundId)
    ? rawChapter.backgroundId
    : DEFAULT_BG_ID;
  const bgImage = THEME_IMAGE_BY_ID.get(bgId) || DEFAULT_BG_IMAGE;

  const volumeNumber = rawChapter.volumeNumber || StoryManager.getVolumeNumberForChapter(chapterNumber);
  const volumeTitle = lang === 'th'
    ? StoryManager.getVolumeTitle(volumeNumber, 'th')
    : (rawChapter.volumeTitle || StoryManager.getVolumeTitle(volumeNumber, 'en'));

  const entries = Array.from({ length: CHAPTER_SIZE }, (_, idx) => {
    const step = idx + 1;
    const found =
      (rawChapter.entries || []).find((e) => !Array.isArray(e) && e?.step === step) ||
      rawChapter.entries?.[idx];
    return normalizeEntry(found, step, contentLang);
  });

  const isContentTh = contentLang === 'th';
  return {
    chapterNumber,
    volumeNumber,
    volumeTitle,
    isAuthored,
    contentLang,
    title: rawChapter.title || (isContentTh ? `บทที่ ${chapterNumber}` : `Chapter ${chapterNumber}`),
    location: rawChapter.location || (isContentTh ? `บทที่ ${chapterNumber}` : `Chapter ${chapterNumber}`),
    summary: rawChapter.summary || '',
    backgroundId: bgId,
    backgroundImage: bgImage,
    keepsake: rawChapter.keepsake || {
      icon: '✨',
      name: isContentTh ? `ตราประจำบทที่ ${chapterNumber}` : `Chapter ${chapterNumber} Seal`,
      description: isContentTh
        ? 'ของที่ระลึกที่ได้รับเมื่อผ่านครบทุกด่านของบทนี้'
        : 'A keepsake earned by completing every level of this chapter.'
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

  static getVolumeTitle(volumeNum, lang = i18n.getLanguage()) {
    const v = Math.max(1, Math.floor(volumeNum || 1));
    if (lang === 'th') {
      return VOLUME_TITLES_TH.get(v) || `เล่มที่ ${v}: บันทึกไร้ที่สิ้นสุด`;
    }
    return VOLUMES_META.get(v) || `Volume ${v}: Endless Chronicles`;
  }

  static getChapter(chapterNum, lang = i18n.getLanguage()) {
    const ch = Math.max(1, Math.floor(chapterNum || 1));
    const cacheKey = `${lang}:${ch}`;
    if (normalizedCache.has(cacheKey)) {
      return normalizedCache.get(cacheKey);
    }

    const override = AUTHORED_CHAPTERS.get(ch);
    const volumeCh = VOLUME_CHAPTERS.get(ch);
    const thChapter = lang === 'th' ? CHAPTERS_TH.get(ch) : null;

    let chapter;
    if (thChapter) {
      const base = override || volumeCh || {};
      chapter = normalizeChapter(
        { ...base, ...thChapter, backgroundId: thChapter.backgroundId || base.backgroundId },
        ch,
        true,
        lang,
        'th'
      );
    } else if (override) {
      chapter = normalizeChapter(override, ch, true, lang, 'en');
    } else if (volumeCh) {
      chapter = normalizeChapter(volumeCh, ch, true, lang, 'en');
    } else {
      chapter = normalizeChapter(EndlessChronicles.generateChapter(ch, lang), ch, false, lang, lang);
    }

    normalizedCache.set(cacheKey, chapter);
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
