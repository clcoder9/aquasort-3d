// Core Game State and Rule Validation

import { LevelGenerator, PALETTES } from './LevelGenerator.js';

const STORAGE_KEY = 'aquasort_game_save_v1';

function getPreviousDateKey(dateKey) {
  if (!dateKey || dateKey.length !== 8) return null;
  const year = parseInt(dateKey.slice(0, 4), 10);
  const month = parseInt(dateKey.slice(4, 6), 10) - 1;
  const day = parseInt(dateKey.slice(6, 8), 10);
  const dt = new Date(year, month, day);
  dt.setDate(dt.getDate() - 1);
  return `${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}${String(dt.getDate()).padStart(2, '0')}`;
}

export class GameState {
  constructor() {
    this.currentLevel = 1;
    this.unlockedLevel = 1;
    this.levelStars = {}; // { levelNum: stars }
    this.levelMoves = {}; // { levelNum: minMoves }
    this.totalStars = 0;

    // Daily Challenge & Special Modes
    this.gameMode = 'campaign'; // 'campaign' | 'daily' | 'blitz' | 'tall' | 'locked' | 'colortarget'
    this.dailyDate = null;
    this.dailyCompleted = false;
    this.dailyStreak = 0;
    this.dailyBonusStars = 0;
    this.lastDailyDate = null;
    this.lastDailyBonusEarned = false;
    this.lastMoveWasNewBest = false;

    this.blitzScore = 0;
    this.blitzStage = 0;
    this.blitzBestScore = 0;
    this.challengeStage = 0;

    // Customization & Unlocks
    this.selectedSkin = 'classic'; // 'classic', 'flask', 'potion', 'decanter', 'chalice'
    this.selectedTheme = 'vibrant'; // 'vibrant', 'apothecary', 'pastel', 'oceanic'
    this.unlockedSkins = ['classic'];
    this.unlockedThemes = ['vibrant'];

    // Story & Settings
    this.syncStoryBackground = true;
    this.lastViewedStoryLevel = 0;

    // Runtime level state
    this.isDailyMode = false;
    this.bottles = [];
    this.initialBottles = [];
    this.bottleCapacity = 4;
    this.lockedBottles = new Set();
    this.initialLockedBottles = [];
    this.bottleColorTargets = new Map();
    this.initialColorTargets = {};
    this.parMoves = 10;
    this.movesCount = 0;
    this.undoStack = [];
    this.extraBottlesUsed = 0;
    this.maxExtraBottles = 2;
    this.selectedBottleIndex = null;
    this.isPouring = false;
    this.isLevelWon = false;

    this.loadProgress();
  }

  getTodayDateKey() {
    const today = new Date();
    return `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
  }

  isDailyCompletedToday(dateKey = this.getTodayDateKey()) {
    return Boolean(dateKey && this.lastDailyDate === dateKey);
  }

  loadProgress() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const data = JSON.parse(saved);
        this.currentLevel = data.currentLevel || 1;
        this.unlockedLevel = data.unlockedLevel || 1;
        this.levelStars = data.levelStars || {};
        this.levelMoves = data.levelMoves || {};
        this.selectedSkin = data.selectedSkin || 'classic';
        const rawTheme = data.selectedTheme || 'vibrant';
        this.selectedTheme = rawTheme === 'neon' ? 'apothecary' : rawTheme;
        this.unlockedSkins = data.unlockedSkins || ['classic'];
        const rawThemes = Array.isArray(data.unlockedThemes) ? data.unlockedThemes : ['vibrant'];
        this.unlockedThemes = [...new Set(rawThemes.map((t) => (t === 'neon' ? 'apothecary' : t)))];
        this.dailyStreak = data.dailyStreak || 0;
        this.dailyBonusStars = data.dailyBonusStars || 0;
        this.lastDailyDate = data.lastDailyDate || null;
        this.dailyCompleted = this.isDailyCompletedToday();
        this.blitzBestScore = data.blitzBestScore || 0;
        this.syncStoryBackground = data.syncStoryBackground !== undefined ? Boolean(data.syncStoryBackground) : true;
        this.lastViewedStoryLevel = data.lastViewedStoryLevel || 0;
        this.calculateTotalStars();
      }
    } catch (e) {
      console.warn('Could not load saved progress:', e);
    }
  }

  saveProgress() {
    try {
      this.calculateTotalStars();
      const data = {
        currentLevel: this.currentLevel,
        unlockedLevel: this.unlockedLevel,
        levelStars: this.levelStars,
        levelMoves: this.levelMoves,
        selectedSkin: this.selectedSkin,
        selectedTheme: this.selectedTheme,
        unlockedSkins: this.unlockedSkins,
        unlockedThemes: this.unlockedThemes,
        dailyStreak: this.dailyStreak,
        dailyBonusStars: this.dailyBonusStars,
        lastDailyDate: this.lastDailyDate,
        blitzBestScore: this.blitzBestScore,
        syncStoryBackground: this.syncStoryBackground,
        lastViewedStoryLevel: this.lastViewedStoryLevel
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.warn('Could not save progress:', e);
    }
  }

  calculateTotalStars() {
    let sum = this.dailyBonusStars || 0;
    for (const lvl in this.levelStars) {
      sum += this.levelStars[lvl] || 0;
    }
    this.totalStars = sum;
    this.checkUnlockables();
  }

  checkUnlockables() {
    // Bottle skin unlocks by total stars or mode mastery:
    // Flask: 15 stars
    // Potion: 45 stars
    // Decanter: 90 stars
    // Royal Chalice: Blitz best >= 3 OR 120 stars
    if (this.totalStars >= 15 && !this.unlockedSkins.includes('flask')) {
      this.unlockedSkins.push('flask');
    }
    if (this.totalStars >= 45 && !this.unlockedSkins.includes('potion')) {
      this.unlockedSkins.push('potion');
    }
    if (this.totalStars >= 90 && !this.unlockedSkins.includes('decanter')) {
      this.unlockedSkins.push('decanter');
    }
    if ((this.blitzBestScore >= 3 || this.totalStars >= 120) && !this.unlockedSkins.includes('chalice')) {
      this.unlockedSkins.push('chalice');
    }

    // Liquid theme unlocks:
    // Vintage Apothecary: 25 stars
    // Pastel Dreams: 60 stars
    // Abyssal Reef (oceanic): Daily streak >= 3 OR 95 stars
    if (this.totalStars >= 25 && !this.unlockedThemes.includes('apothecary')) {
      this.unlockedThemes.push('apothecary');
    }
    if (this.totalStars >= 60 && !this.unlockedThemes.includes('pastel')) {
      this.unlockedThemes.push('pastel');
    }
    if ((this.dailyStreak >= 3 || this.totalStars >= 95) && !this.unlockedThemes.includes('oceanic')) {
      this.unlockedThemes.push('oceanic');
    }
  }

  _loadColorTargets(colorTargetsObj) {
    this.initialColorTargets = JSON.parse(JSON.stringify(colorTargetsObj || {}));
    this.bottleColorTargets = new Map();
    for (const [k, entry] of Object.entries(this.initialColorTargets)) {
      const idx = parseInt(k, 10);
      if (Number.isFinite(idx) && entry) {
        this.bottleColorTargets.set(idx, { ...entry });
      }
    }
  }

  startLevel(levelNum) {
    this.gameMode = 'campaign';
    this.isDailyMode = false;
    this.currentLevel = Math.max(1, Math.min(1000, levelNum));
    const generated = LevelGenerator.generateLevel(this.currentLevel, this.selectedTheme);

    this.bottles = generated.bottles;
    this.initialBottles = JSON.parse(JSON.stringify(generated.initialState));
    this.bottleCapacity = generated.capacity || 4;
    this.initialLockedBottles = [...(generated.lockedBottles || [])];
    this.lockedBottles = new Set(this.initialLockedBottles);
    this._loadColorTargets(generated.colorTargets);
    this.parMoves = generated.parMoves;
    this.movesCount = 0;
    this.undoStack = [];
    this.extraBottlesUsed = 0;
    this.selectedBottleIndex = null;
    this.isPouring = false;
    this.isLevelWon = false;
    this.lastMoveWasNewBest = false;

    return generated;
  }

  startDaily(dateString) {
    this.gameMode = 'daily';
    this.isDailyMode = true;
    this.dailyDate = dateString;
    this.dailyCompleted = this.isDailyCompletedToday(dateString);
    this.lastDailyBonusEarned = false;
    const generated = LevelGenerator.generateDaily(dateString, this.selectedTheme);

    this.bottles = generated.bottles;
    this.initialBottles = JSON.parse(JSON.stringify(generated.initialState));
    this.bottleCapacity = generated.capacity || 4;
    this.initialLockedBottles = [...(generated.lockedBottles || [])];
    this.lockedBottles = new Set(this.initialLockedBottles);
    this._loadColorTargets(generated.colorTargets);
    this.parMoves = generated.parMoves;
    this.movesCount = 0;
    this.undoStack = [];
    this.extraBottlesUsed = 0;
    this.selectedBottleIndex = null;
    this.isPouring = false;
    this.isLevelWon = false;
    this.lastMoveWasNewBest = false;

    return generated;
  }

  startChallengeMode(mode, stage = 0) {
    this.gameMode = mode; // 'blitz' | 'tall' | 'locked' | 'colortarget'
    this.isDailyMode = false;
    if (mode === 'blitz') {
      this.blitzStage = stage;
      if (stage === 0) this.blitzScore = 0;
    } else {
      this.challengeStage = stage;
    }

    const generated = LevelGenerator.generateChallenge(mode, stage, this.selectedTheme);
    this.bottles = generated.bottles;
    this.initialBottles = JSON.parse(JSON.stringify(generated.initialState));
    this.bottleCapacity = generated.capacity || 4;
    this.initialLockedBottles = [...(generated.lockedBottles || [])];
    this.lockedBottles = new Set(this.initialLockedBottles);
    this._loadColorTargets(generated.colorTargets);
    this.parMoves = generated.parMoves;
    this.movesCount = 0;
    this.undoStack = [];
    this.extraBottlesUsed = 0;
    this.selectedBottleIndex = null;
    this.isPouring = false;
    this.isLevelWon = false;
    this.lastMoveWasNewBest = false;

    return generated;
  }

  /**
   * Remaps colors in place when switching palettes so progress & Daily Mode are preserved
   */
  applyThemeToCurrentBoard(theme) {
    const palette = PALETTES[theme] || PALETTES.vibrant;
    const byId = new Map(palette.map((c) => [c.id, c]));

    const remapBottle = (bottle) => {
      if (!bottle) return;
      bottle.forEach((seg) => {
        const entry = byId.get(seg.colorId);
        if (entry) {
          seg.name = entry.name;
          seg.hex = entry.hex;
          seg.emissive = entry.emissive;
        }
      });
    };

    this.bottles.forEach(remapBottle);
    this.initialBottles.forEach(remapBottle);
    this.undoStack.forEach((move) => remapBottle(move.segments));

    this.bottleColorTargets.forEach((target) => {
      const entry = byId.get(target.colorId);
      if (entry) {
        target.name = entry.name;
        target.hex = entry.hex;
      }
    });
    Object.values(this.initialColorTargets).forEach((target) => {
      const entry = byId.get(target.colorId);
      if (entry) {
        target.name = entry.name;
        target.hex = entry.hex;
      }
    });
  }

  isBottleComplete(bottle) {
    if (!bottle || bottle.length !== this.bottleCapacity) return false;
    const firstColor = bottle[0].colorId;
    for (let i = 0; i < bottle.length; i++) {
      if (bottle[i].isMystery && !bottle[i].isRevealed) return false;
      if (bottle[i].colorId !== firstColor) return false;
    }
    return true;
  }

  restartCurrentLevel() {
    this.bottles = JSON.parse(JSON.stringify(this.initialBottles));
    this.lockedBottles = new Set(this.initialLockedBottles);
    this._loadColorTargets(this.initialColorTargets);
    this.movesCount = 0;
    this.undoStack = [];
    this.extraBottlesUsed = 0;
    this.selectedBottleIndex = null;
    this.isPouring = false;
    this.isLevelWon = false;
    this.lastMoveWasNewBest = false;
  }

  canPour(fromIdx, toIdx) {
    if (fromIdx === toIdx || fromIdx === null || toIdx === null) return false;
    if (this.lockedBottles.has(fromIdx) || this.lockedBottles.has(toIdx)) return false;
    const fromBottle = this.bottles[fromIdx];
    const toBottle = this.bottles[toIdx];
    if (!fromBottle || !toBottle || fromBottle.length === 0) return false;
    if (this.isBottleComplete(fromBottle)) return false;
    if (toBottle.length >= this.bottleCapacity) return false;
    const topColor = fromBottle[fromBottle.length - 1].colorId;
    if (this.bottleColorTargets.has(toIdx) && topColor !== this.bottleColorTargets.get(toIdx).colorId) {
      return false;
    }
    if (toBottle.length === 0) return true;
    return toBottle[toBottle.length - 1].colorId === topColor;
  }

  getValidTargets(fromIdx) {
    const targets = [];
    for (let j = 0; j < this.bottles.length; j++) {
      if (this.canPour(fromIdx, j)) targets.push(j);
    }
    return targets;
  }

  hasAnyLegalMove() {
    for (let i = 0; i < this.bottles.length; i++) {
      for (let j = 0; j < this.bottles.length; j++) {
        if (this.canPour(i, j)) return true;
      }
    }
    return false;
  }

  isTriviallyFinishable() {
    if (this.isLevelWon || this.isPouring || this.lockedBottles.size > 0) return false;
    let hasPartialBottle = false;
    for (const bottle of this.bottles) {
      if (bottle.length === 0) continue;
      const color = bottle[0].colorId;
      for (let i = 0; i < bottle.length; i++) {
        if (bottle[i].isMystery && !bottle[i].isRevealed) return false;
        if (bottle[i].colorId !== color) return false;
      }
      if (bottle.length < this.bottleCapacity) {
        hasPartialBottle = true;
      }
    }
    return hasPartialBottle && this.hasAnyLegalMove();
  }

  /**
   * Handle user tap on a bottle
   * Returns: { action: 'select' | 'deselect' | 'pour' | 'invalid' | 'locked', from, to, count, color }
   */
  handleBottleClick(index) {
    if (this.isPouring || this.isLevelWon) return { action: 'ignored' };

    if (this.lockedBottles.has(index)) {
      return { action: 'locked', target: index };
    }

    if (this.selectedBottleIndex === null) {
      if (this.bottles[index].length === 0 || this.isBottleComplete(this.bottles[index])) {
        return { action: 'invalid', target: index };
      }
      this.selectedBottleIndex = index;
      return { action: 'select', index };
    }

    if (this.selectedBottleIndex === index) {
      const prev = this.selectedBottleIndex;
      this.selectedBottleIndex = null;
      return { action: 'deselect', index: prev };
    }

    const fromIdx = this.selectedBottleIndex;
    const toIdx = index;
    const fromBottle = this.bottles[fromIdx];
    const toBottle = this.bottles[toIdx];

    if (toBottle.length >= this.bottleCapacity) {
      this.selectedBottleIndex = null;
      return { action: 'invalid', target: toIdx, reason: 'full' };
    }

    const topUnit = fromBottle[fromBottle.length - 1];
    const colorTarget = this.bottleColorTargets.get(toIdx);
    if (colorTarget && colorTarget.colorId !== topUnit.colorId) {
      this.selectedBottleIndex = null;
      return { action: 'invalid', target: toIdx, reason: 'color_target', targetColor: colorTarget };
    }

    const canPourNow = toBottle.length === 0 || toBottle[toBottle.length - 1].colorId === topUnit.colorId;

    if (!canPourNow) {
      this.selectedBottleIndex = null;
      return { action: 'invalid', target: toIdx, reason: 'mismatch' };
    }

    let consecutive = 0;
    for (let i = fromBottle.length - 1; i >= 0; i--) {
      if (fromBottle[i].isMystery && !fromBottle[i].isRevealed) break;
      if (fromBottle[i].colorId === topUnit.colorId) consecutive++;
      else break;
    }

    const space = this.bottleCapacity - toBottle.length;
    const unitsToMove = Math.min(consecutive, space);

    this.selectedBottleIndex = null;
    return {
      action: 'pour',
      from: fromIdx,
      to: toIdx,
      count: unitsToMove,
      color: topUnit
    };
  }

  /**
   * Mutates board state after pour completes
   */
  executePour(fromIdx, toIdx, count) {
    const fromBottle = this.bottles[fromIdx];
    const toBottle = this.bottles[toIdx];

    const movedSegments = [];
    for (let i = 0; i < count; i++) {
      const seg = fromBottle.pop();
      movedSegments.push(seg);
    }

    let mysteryRevealedIndex = -1;
    if (fromBottle.length > 0) {
      const newTop = fromBottle[fromBottle.length - 1];
      if (newTop.isMystery && !newTop.isRevealed) {
        newTop.isRevealed = true;
        mysteryRevealedIndex = fromBottle.length - 1;
      }
    }

    for (const seg of movedSegments) {
      toBottle.push(seg);
    }

    this.movesCount++;

    const isTargetComplete = this.isBottleComplete(toBottle);
    let unlockedBottles = [];
    if (isTargetComplete && this.lockedBottles.size > 0) {
      unlockedBottles = [...this.lockedBottles];
      this.lockedBottles.clear();
    }

    this.undoStack.push({
      from: fromIdx,
      to: toIdx,
      count: count,
      segments: movedSegments,
      revealedMysteryAt: mysteryRevealedIndex !== -1 ? { bottleIdx: fromIdx, layerIdx: mysteryRevealedIndex } : null,
      unlockedBottles
    });

    const won = this.checkWinCondition();
    if (won) {
      this.isLevelWon = true;
      this.recordVictory();
    }

    return {
      isTargetComplete,
      mysteryRevealedIndex,
      unlockedBottles,
      isLevelWon: won
    };
  }

  /**
   * Reverses the last move from undo stack
   */
  undo() {
    if (this.undoStack.length === 0 || this.isPouring || this.isLevelWon) {
      return null;
    }

    const lastMove = this.undoStack.pop();
    const fromBottle = this.bottles[lastMove.from];
    const toBottle = this.bottles[lastMove.to];

    // If mystery was revealed by this move, re-mask it
    if (lastMove.revealedMysteryAt) {
      const { bottleIdx, layerIdx } = lastMove.revealedMysteryAt;
      if (this.bottles[bottleIdx][layerIdx]) {
        this.bottles[bottleIdx][layerIdx].isRevealed = false;
      }
    }

    // If this move unlocked bottles, re-lock them
    if (lastMove.unlockedBottles && lastMove.unlockedBottles.length > 0) {
      lastMove.unlockedBottles.forEach((idx) => this.lockedBottles.add(idx));
    }

    // Move segments back from toBottle to fromBottle
    for (let i = 0; i < lastMove.count; i++) {
      const seg = toBottle.pop();
      fromBottle.push(seg);
    }

    this.movesCount = Math.max(0, this.movesCount - 1);
    this.selectedBottleIndex = null;

    return lastMove;
  }

  /**
   * Adds an extra empty bottle (helper item)
   */
  canAddExtraBottle() {
    return this.extraBottlesUsed < this.maxExtraBottles && !this.isLevelWon && !this.isPouring;
  }

  addExtraBottle() {
    if (!this.canAddExtraBottle()) return false;
    this.bottles.push([]);
    this.extraBottlesUsed++;
    return true;
  }

  checkWinCondition() {
    for (const bottle of this.bottles) {
      if (bottle.length === 0) continue;
      if (!this.isBottleComplete(bottle)) return false;
    }
    return true;
  }

  calculateStars() {
    // Base rating according to par
    let stars = 3;
    if (this.movesCount > this.parMoves * 1.5) {
      stars = 1;
    } else if (this.movesCount > this.parMoves + 2) {
      stars = 2;
    }

    // Penalize helper bottles used
    if (this.extraBottlesUsed === 1) {
      stars = Math.min(stars, 2);
    } else if (this.extraBottlesUsed >= 2) {
      stars = Math.min(stars, 1);
    }

    return Math.max(1, stars);
  }

  recordVictory() {
    const stars = this.calculateStars();
    this.lastMoveWasNewBest = false;

    if (this.gameMode === 'blitz') {
      this.blitzScore++;
      if (this.blitzScore > this.blitzBestScore) {
        this.blitzBestScore = this.blitzScore;
      }
    } else if (this.isDailyMode) {
      this.lastDailyBonusEarned = false;
      if (this.lastDailyDate !== this.dailyDate) {
        const yesterdayKey = getPreviousDateKey(this.dailyDate);
        if (this.lastDailyDate === yesterdayKey) {
          this.dailyStreak++;
        } else {
          this.dailyStreak = 1;
        }
        this.lastDailyDate = this.dailyDate;
        this.dailyBonusStars += 3;
        this.lastDailyBonusEarned = true;
      }
      this.dailyCompleted = this.isDailyCompletedToday(this.dailyDate);
    } else if (this.gameMode === 'campaign') {
      const prevStars = this.levelStars[this.currentLevel] || 0;
      if (stars > prevStars) {
        this.levelStars[this.currentLevel] = stars;
      }

      const prevMoves = this.levelMoves[this.currentLevel];
      if (prevMoves !== undefined && this.movesCount < prevMoves) {
        this.lastMoveWasNewBest = true;
        this.levelMoves[this.currentLevel] = this.movesCount;
      } else if (prevMoves === undefined) {
        this.levelMoves[this.currentLevel] = this.movesCount;
      }

      if (this.currentLevel >= this.unlockedLevel) {
        this.unlockedLevel = Math.min(1000, this.currentLevel + 1);
      }
    }

    this.saveProgress();
    return stars;
  }

  skipLevel() {
    if (this.gameMode !== 'campaign' || this.currentLevel >= 1000) return false;
    if (!this.levelStars[this.currentLevel]) {
      this.levelStars[this.currentLevel] = 1; // 1 star mercy
    }
    this.currentLevel = Math.min(1000, this.currentLevel + 1);
    this.unlockedLevel = Math.min(1000, Math.max(this.unlockedLevel, this.currentLevel));
    this.saveProgress();
    return true;
  }

  getCompletedLevelsSet() {
    const completed = new Set();
    for (const [lvlStr, stars] of Object.entries(this.levelStars || {})) {
      const lvl = parseInt(lvlStr, 10);
      if (Number.isFinite(lvl) && lvl >= 1 && stars > 0) {
        completed.add(lvl);
      }
    }
    // Retroactively unlock story entries for players already further along (e.g. Level 70)
    const unlocked = Math.max(1, this.unlockedLevel || 1);
    for (let lvl = 1; lvl < unlocked; lvl++) {
      completed.add(lvl);
    }
    return completed;
  }

  getHighestCompletedLevel() {
    let max = 0;
    this.getCompletedLevelsSet().forEach((lvl) => {
      if (lvl > max) max = lvl;
    });
    return max;
  }

  hasUnreadStory() {
    return this.getHighestCompletedLevel() > (this.lastViewedStoryLevel || 0);
  }

  markStoryViewed() {
    const highest = this.getHighestCompletedLevel();
    if (highest > (this.lastViewedStoryLevel || 0)) {
      this.lastViewedStoryLevel = highest;
      this.saveProgress();
    }
  }

  resetAllProgress() {
    this.currentLevel = 1;
    this.unlockedLevel = 1;
    this.levelStars = {};
    this.levelMoves = {};
    this.totalStars = 0;

    this.dailyDate = null;
    this.dailyCompleted = false;
    this.dailyStreak = 0;
    this.dailyBonusStars = 0;
    this.lastDailyDate = null;
    this.lastDailyBonusEarned = false;
    this.lastMoveWasNewBest = false;

    this.blitzScore = 0;
    this.blitzStage = 0;
    this.blitzBestScore = 0;
    this.challengeStage = 0;

    this.selectedSkin = 'classic';
    this.selectedTheme = 'vibrant';
    this.unlockedSkins = ['classic'];
    this.unlockedThemes = ['vibrant'];

    this.lastViewedStoryLevel = 0;
    // Preserve user preference for syncStoryBackground
    this.saveProgress();
  }
}
