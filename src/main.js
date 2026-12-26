// AquaSort 3D - Main Application Entrypoint

import { GameState } from './game/GameState.js';
import { soundManager } from './game/SoundManager.js';
import { hapticManager } from './game/HapticManager.js';
import { SceneManager } from './render/SceneManager.js';
import { UIManager } from './ui/UIManager.js';
import { LevelGenerator } from './game/LevelGenerator.js';
import { StoryManager } from './story/StoryManager.js';
import { i18n } from './i18n/I18nManager.js';

class AquaSortGame {
  constructor() {
    this.gameState = new GameState();
    this.sound = soundManager;
    this.haptic = hapticManager;

    const container = document.getElementById('canvas-container');
    this.sceneManager = new SceneManager(container);

    this.uiManager = new UIManager(
      this.gameState,
      this.sound,
      this.haptic,
      {
        onSelectLevel: (lvl) => this.loadLevel(lvl),
        onRestart: () => this.restartLevel(),
        onUndo: () => this.handleUndo(),
        onAddExtraBottle: () => this.handleAddExtraBottle(),
        onHint: () => this.handleHint(),
        onBgChange: () => this.cycleBackground(),
        onSkinChange: (skin) => this.handleSkinChange(skin),
        onThemeChange: (theme) => this.handleThemeChange(theme),
        onAutoSolve: () => this.handleAutoSolve(),
        onQuickFinish: () => this.handleAutoSolve(),
        onSkipLevel: () => this.handleSkipLevel(),
        onStartDaily: () => this.startDailyChallenge(),
        onStartBlitz: () => this.startBlitzMode(),
        onStartChallenge: (mode) => this.startSpecialChallenge(mode, 0),
        onNextLevel: () => this.handleVictoryPrimaryAction(),
        onSyncBackgroundToggle: (enabled) => this.handleSyncBackgroundToggle(enabled),
        onResetProgress: () => this.handleResetProgress()
      }
    );

    this.isAutoSolving = false;
    this.autoSolveRunId = 0;
    this.autoSolveTimer = null;
    this.pendingSkinChange = null;
    this.wasDeadlocked = false;
    this.manualBackgroundChapter = null;

    // Input queue during active pour (up to 2 taps)
    this.queuedClicks = [];

    // Combo tracking
    this.comboCount = 0;
    this.lastMoveTime = 0;

    // Blitz countdown state
    this.blitzTimerId = null;
    this.blitzNextTimer = null;
    this.victoryModalTimer = null;
    this.blitzTimeLeft = 0;
    this.blitzGameOver = false;

    // Drag-to-pour gesture state
    this.dragState = null;

    this.setupPointerEvents();
    this.setupKeyboardShortcuts();
    this.registerServiceWorker();

    const urlLevel = parseInt(new URLSearchParams(window.location.search).get('level'), 10);
    const startLevel = (Number.isFinite(urlLevel) && urlLevel >= 1 && urlLevel <= 1000)
      ? urlLevel
      : this.gameState.currentLevel;
    this.loadLevel(startLevel);
  }

  getBoardOptions(extra = {}) {
    return {
      capacity: this.gameState.bottleCapacity,
      lockedIndices: this.gameState.lockedBottles,
      colorTargets: this.gameState.bottleColorTargets,
      ...extra
    };
  }

  hasOpenModal() {
    return Boolean(document.querySelector('dialog[open]'));
  }

  syncAssistUI(notifyDeadlock = false) {
    if (this.gameState.isLevelWon || this.gameState.isPouring) {
      this.uiManager.setQuickFinishVisible(false);
      this.uiManager.setDeadlockState(false);
      this.wasDeadlocked = false;
      return;
    }

    const canFinish = this.gameState.isTriviallyFinishable() && !this.isAutoSolving;
    this.uiManager.setQuickFinishVisible(canFinish);

    const hasMove = this.gameState.hasAnyLegalMove();
    const isDeadlocked = !hasMove && !this.isAutoSolving;
    this.uiManager.setDeadlockState(isDeadlocked);
    if (notifyDeadlock && isDeadlocked && !this.wasDeadlocked) {
      this.uiManager.showToast(i18n.t('toasts.deadlock'), 2800);
    }
    this.wasDeadlocked = isDeadlocked;
  }

  stopBlitzTimer() {
    if (this.blitzTimerId) {
      clearInterval(this.blitzTimerId);
      this.blitzTimerId = null;
    }
  }

  startBlitzClock() {
    this.stopBlitzTimer();
    this.blitzGameOver = false;
    this.uiManager.setBlitzTimer(this.blitzTimeLeft);

    this.blitzTimerId = setInterval(() => {
      if (this.gameState.gameMode !== 'blitz' || this.blitzGameOver) {
        this.stopBlitzTimer();
        return;
      }
      // Pause Blitz clock cleanly while any dialog/modal is open
      if (this.hasOpenModal() || this.uiManager.isLangMenuOpen()) return;

      this.blitzTimeLeft -= 1;
      this.uiManager.setBlitzTimer(this.blitzTimeLeft);
      if (this.blitzTimeLeft <= 0) {
        this.stopBlitzTimer();
        this.clearPendingTimers();
        this.blitzGameOver = true;
        this.cancelAutoSolve();
        this.sceneManager.pourAnimator.cancel();
        this.gameState.isPouring = false;
        this.queuedClicks = [];
        this.gameState.isLevelWon = true;
        this.uiManager.setQuickFinishVisible(false);
        this.uiManager.setDeadlockState(false);
        this.uiManager.showBlitzSummary(this.gameState.blitzScore, this.gameState.blitzBestScore);
      }
    }, 1000);
  }

  clearPendingTimers() {
    if (this.blitzNextTimer) {
      clearTimeout(this.blitzNextTimer);
      this.blitzNextTimer = null;
    }
    if (this.victoryModalTimer) {
      clearTimeout(this.victoryModalTimer);
      this.victoryModalTimer = null;
    }
  }

  cancelAutoSolve() {
    this.autoSolveRunId++;
    this.isAutoSolving = false;
    if (this.autoSolveTimer) {
      clearTimeout(this.autoSolveTimer);
      this.autoSolveTimer = null;
    }
    this.sound.stopPourSound();
  }

  resetCombo() {
    this.comboCount = 0;
    this.lastMoveTime = 0;
  }

  registerServiceWorker() {
    if (!('serviceWorker' in navigator) || !window.location.protocol.startsWith('http')) {
      return;
    }

    if (import.meta.env.DEV) {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((reg) => reg.unregister());
      }).catch(() => {});
      if ('caches' in window) {
        caches.keys().then((keys) => {
          keys.filter((k) => k.startsWith('aquasort-3d-')).forEach((k) => caches.delete(k));
        }).catch(() => {});
      }
      return;
    }

    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('ServiceWorker registration error:', err);
      });
    });
  }

  applyRandomBackground() {
    this.sceneManager.setRandomBackground();
  }

  loadLevel(levelNum) {
    this.clearPendingTimers();
    this.cancelAutoSolve();
    this.stopBlitzTimer();
    this.queuedClicks = [];
    this.pendingSkinChange = null;
    this.resetCombo();
    this.gameState.startLevel(levelNum);
    if (this.gameState.syncStoryBackground) {
      const chapter = StoryManager.getChapterForLevel(this.gameState.currentLevel);
      if (this.manualBackgroundChapter !== chapter.chapterNumber) {
        this.sceneManager.setBackgroundById(chapter.backgroundId);
        this.manualBackgroundChapter = null;
      }
    } else {
      this.applyRandomBackground();
    }
    this.sceneManager.setupBoard(this.gameState.bottles, this.gameState.selectedSkin, this.getBoardOptions());
    this.uiManager.updateHUD();
    this.syncAssistUI(false);
  }

  startDailyChallenge() {
    this.clearPendingTimers();
    this.cancelAutoSolve();
    this.stopBlitzTimer();
    this.queuedClicks = [];
    this.pendingSkinChange = null;
    this.resetCombo();
    const today = new Date();
    const dateKey = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
    this.gameState.startDaily(dateKey);
    this.applyRandomBackground();
    this.sceneManager.setupBoard(this.gameState.bottles, this.gameState.selectedSkin, this.getBoardOptions());
    this.uiManager.updateHUD();
    this.syncAssistUI(false);
  }

  startBlitzMode() {
    this.clearPendingTimers();
    this.cancelAutoSolve();
    this.queuedClicks = [];
    this.pendingSkinChange = null;
    this.resetCombo();
    this.blitzTimeLeft = 90;
    this.gameState.startChallengeMode('blitz', 0);
    this.applyRandomBackground();
    this.sceneManager.setupBoard(this.gameState.bottles, this.gameState.selectedSkin, this.getBoardOptions());
    this.startBlitzClock();
    this.syncAssistUI(false);
    this.uiManager.showToast(i18n.t('toasts.blitzStart'));
  }

  startSpecialChallenge(mode, stage = 0) {
    this.clearPendingTimers();
    this.cancelAutoSolve();
    this.stopBlitzTimer();
    this.queuedClicks = [];
    this.pendingSkinChange = null;
    this.resetCombo();
    this.gameState.startChallengeMode(mode, stage);
    this.applyRandomBackground();
    this.sceneManager.setupBoard(this.gameState.bottles, this.gameState.selectedSkin, this.getBoardOptions());
    this.uiManager.updateHUD();
    this.syncAssistUI(false);
    if (mode === 'locked') {
      this.uiManager.showToast(i18n.t('toasts.lockedHint'));
    } else if (mode === 'tall') {
      this.uiManager.showToast(i18n.t('toasts.tallActive'));
    } else if (mode === 'colortarget') {
      const target = [...this.gameState.bottleColorTargets.values()][0];
      this.uiManager.showToast(target
        ? i18n.t('toasts.colorTargetRing', { color: i18n.colorName(target.name) })
        : i18n.t('toasts.colorTargetGeneric'));
    }
  }

  handleVictoryPrimaryAction() {
    if (this.gameState.gameMode === 'blitz') {
      this.loadLevel(this.gameState.currentLevel);
    } else if (this.gameState.gameMode === 'daily') {
      this.loadLevel(this.gameState.currentLevel);
    } else if (['tall', 'locked', 'colortarget'].includes(this.gameState.gameMode)) {
      this.startSpecialChallenge(this.gameState.gameMode, this.gameState.challengeStage + 1);
    } else {
      const nextLvl = Math.min(1000, this.gameState.currentLevel + 1);
      this.loadLevel(nextLvl);
    }
  }

  restartLevel() {
    this.clearPendingTimers();
    this.cancelAutoSolve();
    this.queuedClicks = [];
    this.pendingSkinChange = null;
    this.resetCombo();
    if (this.gameState.gameMode === 'blitz' && this.blitzGameOver) {
      this.startBlitzMode();
      return;
    }
    this.gameState.restartCurrentLevel();
    this.sceneManager.setupBoard(this.gameState.bottles, this.gameState.selectedSkin, this.getBoardOptions());
    this.uiManager.updateHUD();
    this.syncAssistUI(false);
  }

  cycleBackground() {
    if (this.gameState.gameMode === 'campaign') {
      this.manualBackgroundChapter = StoryManager.getChapterNumberForLevel(this.gameState.currentLevel);
    }
    this.sceneManager.cycleBackground();
  }

  handleSyncBackgroundToggle(enabled) {
    this.gameState.syncStoryBackground = Boolean(enabled);
    this.gameState.saveProgress();
    if (enabled && this.gameState.gameMode === 'campaign') {
      this.manualBackgroundChapter = null;
      const chapter = StoryManager.getChapterForLevel(this.gameState.currentLevel);
      this.sceneManager.setBackgroundById(chapter.backgroundId);
      this.uiManager.showToast(i18n.t('toasts.roomSynced', { ch: chapter.chapterNumber }), 1800);
    }
  }

  handleResetProgress() {
    this.clearPendingTimers();
    this.cancelAutoSolve();
    this.stopBlitzTimer();
    this.queuedClicks = [];
    this.pendingSkinChange = null;
    this.manualBackgroundChapter = null;
    this.blitzTimeLeft = 0;
    this.blitzGameOver = false;
    this.resetCombo();
    this.gameState.resetAllProgress();
    this.loadLevel(1);
    this.uiManager.showToast(i18n.t('toasts.progressReset'), 2600);
  }

  handleSkinChange(skin) {
    if (this.gameState.isPouring) {
      this.pendingSkinChange = skin;
      this.uiManager.showToast(i18n.t('toasts.skinDeferred'), 1600);
      return;
    }
    this.pendingSkinChange = null;
    this.sceneManager.setupBoard(this.gameState.bottles, skin, this.getBoardOptions({ skipIntro: true }));
  }

  handleThemeChange(theme) {
    this.gameState.applyThemeToCurrentBoard(theme);
    this.gameState.bottles.forEach((bottle, idx) => {
      this.sceneManager.updateBottleLiquid(idx, bottle);
    });
    this.sceneManager.updateColorTargets(this.gameState.bottleColorTargets);
  }

  setupPointerEvents() {
    const dom = this.sceneManager.renderer.domElement;

    const getCoords = (e) => ({
      x: e.clientX ?? (e.touches && e.touches[0].clientX),
      y: e.clientY ?? (e.touches && e.touches[0].clientY)
    });

    const onPointerDown = (e) => {
      if (this.isAutoSolving || this.gameState.isLevelWon) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const { x, y } = getCoords(e);
      if (x === undefined || y === undefined) return;

      const hitIndex = this.sceneManager.getBottleAtScreenCoords(x, y);

      // Buffer quick taps during an active pour so play feels ultra-responsive
      if (this.gameState.isPouring) {
        if (hitIndex !== null && this.queuedClicks.length < 2) {
          this.queuedClicks.push(hitIndex);
        }
        return;
      }

      if (this.dragState) return;
      this.queuedClicks = [];

      if (hitIndex === null) {
        if (this.gameState.selectedBottleIndex !== null) {
          const prevIdx = this.gameState.selectedBottleIndex;
          this.gameState.selectedBottleIndex = null;
          this.sceneManager.setSelectedBottle(null);
          this.sound.playDeselect(this.getBottleAudioContext(prevIdx));
        }
        return;
      }

      const bottleData = this.gameState.bottles[hitIndex];
      const canStartDrag =
        !this.gameState.lockedBottles.has(hitIndex) &&
        bottleData.length > 0 &&
        !this.gameState.isBottleComplete(bottleData);

      this.dragState = {
        pointerId: e.pointerId,
        index: hitIndex,
        startX: x,
        startY: y,
        isDragging: false,
        canStartDrag
      };
    };

    const onPointerMove = (e) => {
      if (!this.dragState || e.pointerId !== this.dragState.pointerId || this.gameState.isPouring || this.isAutoSolving) return;
      const { x, y } = getCoords(e);
      if (x === undefined || y === undefined) return;

      const dist = Math.hypot(x - this.dragState.startX, y - this.dragState.startY);
      if (!this.dragState.isDragging && this.dragState.canStartDrag && dist > 14) {
        this.dragState.isDragging = true;
        const wasAlreadySelected = this.gameState.selectedBottleIndex === this.dragState.index;
        if (this.gameState.selectedBottleIndex !== null && !wasAlreadySelected) {
          this.gameState.selectedBottleIndex = null;
          this.sceneManager.setSelectedBottle(null);
        }
        if (!wasAlreadySelected) {
          this.sound.playSelect(this.getBottleAudioContext(this.dragState.index));
          this.haptic.tap();
        }
        this.sceneManager.startDragBottle(this.dragState.index);
      }

      if (this.dragState.isDragging) {
        const hoveredIdx = this.sceneManager.getBottleAtScreenCoords(x, y, this.dragState.index);
        const isValid = hoveredIdx !== null && this.gameState.canPour(this.dragState.index, hoveredIdx);
        this.sceneManager.updateDragBottle(x, y, hoveredIdx, isValid);
      }
    };

    const onPointerUp = (e) => {
      if (!this.dragState || e.pointerId !== this.dragState.pointerId) return;
      const state = this.dragState;
      this.dragState = null;

      if (state.isDragging) {
        const { x, y } = getCoords(e);
        const targetIdx = (x !== undefined && y !== undefined)
          ? this.sceneManager.getBottleAtScreenCoords(x, y, state.index)
          : null;

        if (targetIdx !== null && this.gameState.canPour(state.index, targetIdx)) {
          this.sceneManager.endDragBottle(true);
          this.gameState.selectedBottleIndex = state.index;
          const res = this.gameState.handleBottleClick(targetIdx);
          if (res.action === 'pour') {
            this.executePourAnimation(res);
          } else {
            this.sceneManager.setSelectedBottle(null);
          }
        } else {
          this.sceneManager.endDragBottle(false);
          this.gameState.selectedBottleIndex = null;
          if (targetIdx !== null && this.gameState.lockedBottles.has(targetIdx)) {
            this.handleLockedFeedback(targetIdx);
          } else {
            this.sound.playDeselect(this.getBottleAudioContext(state.index));
          }
        }
      } else {
        this.processBottleInteraction(state.index);
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  }

  setupKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

      const victoryOpen = this.uiManager.modalVictory.open;
      if (victoryOpen && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        this.uiManager.closeModal(this.uiManager.modalVictory);
        this.handleVictoryPrimaryAction();
        return;
      }

      if (this.hasOpenModal() || this.uiManager.isLangMenuOpen()) return;

      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        this.handleUndo();
        return;
      }
      if (key === 'z') {
        this.handleUndo();
      } else if (key === 'h') {
        this.handleHint();
      } else if (key === 'r') {
        this.restartLevel();
      } else if (key === 'b') {
        this.cycleBackground();
      } else if (key === 'j') {
        this.sound.playUIClick();
        this.uiManager.openJournal();
      } else if (key === 'm') {
        const active = this.sound.toggleSound();
        this.uiManager.elBtnSound.textContent = active ? '🔊' : '🔇';
        if (this.uiManager.elSettingAudio) this.uiManager.elSettingAudio.checked = active;
      } else if (/^[1-9]$/.test(key) || key === '0') {
        const idx = key === '0' ? 9 : parseInt(key, 10) - 1;
        if (idx < this.gameState.bottles.length) {
          if (this.gameState.isPouring) {
            if (this.queuedClicks.length < 2) this.queuedClicks.push(idx);
          } else {
            this.processBottleInteraction(idx);
          }
        }
      }
    });
  }

  getBottleAudioContext(index) {
    const cap = Math.max(1, this.gameState.bottleCapacity || 4);
    const segments = this.gameState.bottles[index];
    const fillRatio = segments ? segments.length / cap : 0.5;

    let pan = 0;
    const bottles = this.sceneManager && this.sceneManager.bottles;
    if (bottles && bottles[index] && bottles[index].basePos) {
      let maxAbsX = 0;
      for (let i = 0; i < bottles.length; i++) {
        const bp = bottles[i] && bottles[i].basePos;
        if (bp) maxAbsX = Math.max(maxAbsX, Math.abs(bp.x));
      }
      if (maxAbsX > 0.01) {
        pan = (bottles[index].basePos.x / maxAbsX) * 0.42;
      }
    }

    return { fillRatio, pan };
  }

  handleLockedFeedback(targetIdx) {
    this.sound.playError(this.getBottleAudioContext(targetIdx));
    this.haptic.error();
    this.sceneManager.shakeBottle(targetIdx);
    this.uiManager.showToast(i18n.t('toasts.lockedFlask'), 2200);
  }

  processBottleInteraction(index) {
    const res = this.gameState.handleBottleClick(index);

    if (res.action === 'locked') {
      this.handleLockedFeedback(res.target);
    } else if (res.action === 'select') {
      this.sound.playSelect(this.getBottleAudioContext(res.index));
      this.haptic.tap();
      this.sceneManager.setSelectedBottle(res.index, this.gameState.getValidTargets(res.index));
    } else if (res.action === 'deselect') {
      this.sound.playDeselect(this.getBottleAudioContext(index));
      this.sceneManager.setSelectedBottle(null);
    } else if (res.action === 'switch_select') {
      this.sound.playSelect(this.getBottleAudioContext(res.to));
      this.haptic.tap();
      this.sceneManager.setSelectedBottle(res.to, this.gameState.getValidTargets(res.to));
    } else if (res.action === 'invalid') {
      this.sceneManager.setSelectedBottle(null);
      this.sound.playError(this.getBottleAudioContext(res.target));
      this.haptic.error();
      this.sceneManager.shakeBottle(res.target);
      if (res.reason === 'full') {
        this.uiManager.showToast(i18n.t('toasts.bottleFull'), 1600);
      } else if (res.reason === 'mismatch') {
        this.uiManager.showToast(i18n.t('toasts.colorMismatch'), 1600);
      } else if (res.reason === 'color_target' && res.targetColor) {
        this.uiManager.showToast(i18n.t('toasts.colorTargetInvalid', { color: i18n.colorName(res.targetColor.name) }), 2000);
      }
    } else if (res.action === 'pour') {
      this.executePourAnimation(res);
    }

    return res.action;
  }

  drainQueuedClick() {
    while (!this.gameState.isPouring && !this.gameState.isLevelWon && !this.isAutoSolving && this.queuedClicks.length > 0) {
      const nextIdx = this.queuedClicks.shift();
      if (nextIdx >= 0 && nextIdx < this.gameState.bottles.length) {
        const action = this.processBottleInteraction(nextIdx);
        if (action === 'invalid' || action === 'locked') {
          this.queuedClicks = [];
          break;
        }
      }
    }
  }

  executePourAnimation(res, onCompleteCallback) {
    this.gameState.isPouring = true;
    const fromIdx = res.from;
    const toIdx = res.to;
    const count = res.count;
    const color = res.color;

    this.sceneManager.clearSelectionForPour(fromIdx);
    this.uiManager.updateHUD();

    const donorBottle = this.sceneManager.bottles[fromIdx];
    const receiverBottle = this.sceneManager.bottles[toIdx];

    const fromBefore = this.gameState.bottles[fromIdx].map((s) => ({ ...s }));
    const toBefore = this.gameState.bottles[toIdx].map((s) => ({ ...s }));

    const runId = this.autoSolveRunId;

    this.sceneManager.pourAnimator.animatePour({
      donorBottle,
      donorLiquid: donorBottle.liquid,
      receiverBottle,
      receiverLiquid: receiverBottle.liquid,
      pourCount: count,
      color,
      fromSegmentsBefore: fromBefore,
      toSegmentsBefore: toBefore,
      onPourStart: (durationSec) => {
        const cap = Math.max(1, this.gameState.bottleCapacity || 4);
        const receiverCtx = this.getBottleAudioContext(toIdx);
        this.sound.startPourSound(durationSec, {
          toFill: toBefore.length / cap,
          toEndFill: Math.min(1, (toBefore.length + count) / cap),
          pan: receiverCtx.pan
        });
        this.haptic.pour();
      },
      onComplete: () => {
        if (runId !== this.autoSolveRunId) {
          this.gameState.isPouring = false;
          this.uiManager.updateHUD();
          return;
        }

        const result = this.gameState.executePour(fromIdx, toIdx, count);

        // Combo tracking
        const now = performance.now();
        if (now - this.lastMoveTime < 4500) {
          this.comboCount++;
        } else {
          this.comboCount = 1;
        }
        this.lastMoveTime = now;

        this.sceneManager.updateBottleLiquid(fromIdx, this.gameState.bottles[fromIdx]);
        this.sceneManager.updateBottleLiquid(toIdx, this.gameState.bottles[toIdx]);

        if (this.comboCount >= 2 && !result.isTargetComplete) {
          this.sound.playComboChime(this.comboCount, this.getBottleAudioContext(toIdx));
          this.uiManager.showCombo(this.comboCount);
        }

        if (result.mysteryRevealedIndex !== -1) {
          const revealedSeg = this.gameState.bottles[fromIdx][result.mysteryRevealedIndex];
          this.sound.playReveal(this.getBottleAudioContext(fromIdx));
          this.haptic.reveal();
          if (revealedSeg) {
            this.sceneManager.celebrateMysteryReveal(
              fromIdx,
              result.mysteryRevealedIndex,
              revealedSeg.hex,
              revealedSeg.emissive
            );
          }
        }

        if (result.isTargetComplete) {
          const targetAudio = this.getBottleAudioContext(toIdx);
          this.sound.playCorkPop(targetAudio);
          // Anchor final winning bottle in base D major so it transitions seamlessly into playVictory()
          this.sound.playBottleComplete(result.isLevelWon ? 0 : this.comboCount, targetAudio);
          this.sceneManager.celebrateBottleComplete(toIdx, color.hex);
          if (this.comboCount >= 2) this.uiManager.showCombo(this.comboCount);
        }

        if (result.unlockedBottles && result.unlockedBottles.length > 0) {
          this.sound.playUnlock(this.getBottleAudioContext(result.unlockedBottles[0]));
          result.unlockedBottles.forEach((idx) => this.sceneManager.unlockBottleVisual(idx));
          this.uiManager.showToast(i18n.t('toasts.bottleUnlocked'), 2400);
        }

        this.gameState.isPouring = false;
        if (this.pendingSkinChange) {
          const deferredSkin = this.pendingSkinChange;
          this.pendingSkinChange = null;
          this.sceneManager.setupBoard(this.gameState.bottles, deferredSkin, this.getBoardOptions({ skipIntro: true }));
        }
        this.uiManager.updateHUD();
        this.syncAssistUI(!result.isLevelWon);

        if (result.isLevelWon) {
          this.queuedClicks = [];
          if (this.gameState.gameMode === 'blitz') {
            this.blitzTimeLeft += 15;
            this.uiManager.setBlitzTimer(this.blitzTimeLeft);
            this.uiManager.showToast(i18n.t('toasts.blitzCleared', { score: this.gameState.blitzScore }), 1600);
            if (this.blitzNextTimer) clearTimeout(this.blitzNextTimer);
            this.blitzNextTimer = setTimeout(() => {
              this.blitzNextTimer = null;
              if (this.gameState.gameMode === 'blitz' && !this.blitzGameOver) {
                this.gameState.startChallengeMode('blitz', this.gameState.blitzStage + 1);
                this.sceneManager.setupBoard(this.gameState.bottles, this.gameState.selectedSkin, this.getBoardOptions());
                this.uiManager.updateHUD();
              }
            }, 650);
          } else {
            const stars = this.gameState.calculateStars();
            if (this.victoryModalTimer) clearTimeout(this.victoryModalTimer);
            this.victoryModalTimer = setTimeout(() => {
              this.victoryModalTimer = null;
              if (this.gameState.isLevelWon) {
                this.uiManager.showVictory(stars);
              }
            }, result.isTargetComplete ? 420 : 120);
          }
          if (onCompleteCallback) onCompleteCallback();
          return;
        }

        if (onCompleteCallback) {
          onCompleteCallback();
        } else {
          this.drainQueuedClick();
        }
      }
    });
  }

  handleUndo() {
    if (this.gameState.isPouring) return;
    this.cancelAutoSolve();
    this.queuedClicks = [];
    const undoneMove = this.gameState.undo();
    if (undoneMove) {
      this.sound.playUndo();
      this.haptic.tap();
      this.sceneManager.updateBottleLiquid(undoneMove.from, this.gameState.bottles[undoneMove.from]);
      this.sceneManager.updateBottleLiquid(undoneMove.to, this.gameState.bottles[undoneMove.to]);
      this.sceneManager.updateColorTargets(this.gameState.bottleColorTargets);
      if (undoneMove.unlockedBottles && undoneMove.unlockedBottles.length > 0) {
        undoneMove.unlockedBottles.forEach((idx) => this.sceneManager.setBottleLocked(idx, true));
      }
      this.sceneManager.setSelectedBottle(null);
      this.uiManager.updateHUD();
      this.syncAssistUI(false);
    }
  }

  handleAddExtraBottle() {
    if (!this.gameState.canAddExtraBottle()) {
      this.sound.playError();
      return;
    }

    const added = this.gameState.addExtraBottle();
    if (added) {
      this.sound.playSelect({ fillRatio: 0, pan: 0.25 });
      this.haptic.tap();
      this.sceneManager.addExtraBottleVisual(this.gameState.bottles, this.gameState.selectedSkin, this.getBoardOptions());
      this.uiManager.updateHUD();
      this.syncAssistUI(false);
    }
  }

  handleHint() {
    if (this.gameState.isPouring || this.gameState.isLevelWon || this.isAutoSolving) return;

    const path = LevelGenerator.solve(
      this.gameState.bottles,
      this.gameState.bottleCapacity,
      12000,
      this.gameState.lockedBottles,
      this.gameState.bottleColorTargets
    );
    if (path && path.length > 0) {
      const nextMove = path[0];
      this.sound.playUIClick();
      this.haptic.tap();
      this.sceneManager.highlightHint(nextMove.from, nextMove.to);
    } else {
      this.sound.playError();
      this.haptic.error();
      if (this.uiManager.openGiveUpModal) {
        this.uiManager.openGiveUpModal(i18n.t('toasts.hintNoMove'));
      } else {
        this.uiManager.openModal(this.uiManager.modalGiveUp);
      }
    }
  }

  handleAutoSolve() {
    if (this.isAutoSolving || this.gameState.isPouring) return;

    const path = LevelGenerator.solve(
      this.gameState.bottles,
      this.gameState.bottleCapacity,
      12000,
      this.gameState.lockedBottles,
      this.gameState.bottleColorTargets
    );
    if (!path || path.length === 0) {
      this.sound.playError();
      this.uiManager.showToast(i18n.t('toasts.autoSolveNoPath'));
      return;
    }

    this.cancelAutoSolve();
    const runId = this.autoSolveRunId;
    this.isAutoSolving = true;
    this.uiManager.setQuickFinishVisible(false);
    let stepIndex = 0;

    const executeNextStep = () => {
      if (runId !== this.autoSolveRunId || stepIndex >= path.length || this.gameState.isLevelWon) {
        if (runId === this.autoSolveRunId) {
          this.isAutoSolving = false;
          this.syncAssistUI(false);
        }
        return;
      }

      const move = path[stepIndex];
      stepIndex++;

      this.gameState.selectedBottleIndex = move.from;
      const res = this.gameState.handleBottleClick(move.to);
      if (res.action === 'pour') {
        this.executePourAnimation(res, () => {
          if (runId !== this.autoSolveRunId) return;
          this.autoSolveTimer = setTimeout(executeNextStep, 220);
        });
      } else {
        this.isAutoSolving = false;
      }
    };

    executeNextStep();
  }

  handleSkipLevel() {
    if (this.gameState.gameMode !== 'campaign' || this.gameState.currentLevel >= 1000) return;
    this.cancelAutoSolve();
    this.gameState.skipLevel();
    this.loadLevel(this.gameState.currentLevel);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__game = new AquaSortGame();
});
