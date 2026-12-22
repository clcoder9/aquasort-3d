// AquaSort 3D - Main Application Entrypoint

import { GameState } from './game/GameState.js';
import { soundManager } from './game/SoundManager.js';
import { hapticManager } from './game/HapticManager.js';
import { SceneManager } from './render/SceneManager.js';
import { UIManager } from './ui/UIManager.js';
import { LevelGenerator } from './game/LevelGenerator.js';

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
        onToggleColorblind: () => this.toggleColorblindMode(),
        onSkinChange: (skin) => this.handleSkinChange(skin),
        onThemeChange: (theme) => this.handleThemeChange(theme),
        onAutoSolve: () => this.handleAutoSolve(),
        onSkipLevel: () => this.handleSkipLevel(),
        onStartDaily: () => this.startDailyChallenge(),
        onStartBlitz: () => this.startBlitzMode(),
        onStartChallenge: (mode) => this.startSpecialChallenge(mode, 0),
        onNextLevel: () => this.handleVictoryPrimaryAction()
      }
    );

    this.isAutoSolving = false;
    this.autoSolveRunId = 0;
    this.autoSolveTimer = null;

    // Input queue during active pour (up to 2 taps)
    this.queuedClicks = [];

    // Combo tracking
    this.comboCount = 0;
    this.lastMoveTime = 0;

    // Blitz countdown state
    this.blitzTimerId = null;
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

  getBoardOptions() {
    return {
      capacity: this.gameState.bottleCapacity,
      lockedIndices: this.gameState.lockedBottles,
      colorblind: this.gameState.colorblindMode
    };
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
      this.blitzTimeLeft -= 1;
      this.uiManager.setBlitzTimer(this.blitzTimeLeft);
      if (this.blitzTimeLeft <= 0) {
        this.stopBlitzTimer();
        this.blitzGameOver = true;
        this.cancelAutoSolve();
        this.queuedClicks = [];
        this.gameState.isLevelWon = true;
        this.uiManager.showBlitzSummary(this.gameState.blitzScore, this.gameState.blitzBestScore);
      }
    }, 1000);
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
    const theme = this.sceneManager.backgroundManager.randomize(
      this.sceneManager.scene,
      this.sceneManager.lights
    );
    this.sceneManager.applyStudioEnvironment(theme);
  }

  loadLevel(levelNum) {
    this.cancelAutoSolve();
    this.stopBlitzTimer();
    this.queuedClicks = [];
    this.resetCombo();
    this.gameState.startLevel(levelNum);
    this.applyRandomBackground();
    this.sceneManager.setupBoard(this.gameState.bottles, this.gameState.selectedSkin, this.getBoardOptions());
    this.uiManager.updateHUD();
  }

  startDailyChallenge() {
    this.cancelAutoSolve();
    this.stopBlitzTimer();
    this.queuedClicks = [];
    this.resetCombo();
    const today = new Date();
    const dateKey = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
    this.gameState.startDaily(dateKey);
    this.applyRandomBackground();
    this.sceneManager.setupBoard(this.gameState.bottles, this.gameState.selectedSkin, this.getBoardOptions());
    this.uiManager.updateHUD();
  }

  startBlitzMode() {
    this.cancelAutoSolve();
    this.queuedClicks = [];
    this.resetCombo();
    this.blitzTimeLeft = 90;
    this.gameState.startChallengeMode('blitz', 0);
    this.applyRandomBackground();
    this.sceneManager.setupBoard(this.gameState.bottles, this.gameState.selectedSkin, this.getBoardOptions());
    this.startBlitzClock();
    this.uiManager.showToast('⚡ Blitz started! +15s per solved board!');
  }

  startSpecialChallenge(mode, stage = 0) {
    this.cancelAutoSolve();
    this.stopBlitzTimer();
    this.queuedClicks = [];
    this.resetCombo();
    this.gameState.startChallengeMode(mode, stage);
    this.applyRandomBackground();
    this.sceneManager.setupBoard(this.gameState.bottles, this.gameState.selectedSkin, this.getBoardOptions());
    this.uiManager.updateHUD();
    if (mode === 'locked') {
      this.uiManager.showToast('🔒 Complete any 1 color to unlock the sealed bottle!');
    } else if (mode === 'tall') {
      this.uiManager.showToast('🧪 5-Layer Tall Carafes active!');
    }
  }

  handleVictoryPrimaryAction() {
    if (this.gameState.gameMode === 'blitz') {
      this.loadLevel(this.gameState.currentLevel);
    } else if (this.gameState.gameMode === 'daily') {
      this.loadLevel(this.gameState.currentLevel);
    } else if (this.gameState.gameMode === 'tall' || this.gameState.gameMode === 'locked') {
      this.startSpecialChallenge(this.gameState.gameMode, this.gameState.challengeStage + 1);
    } else {
      const nextLvl = Math.min(1000, this.gameState.currentLevel + 1);
      this.loadLevel(nextLvl);
    }
  }

  restartLevel() {
    this.cancelAutoSolve();
    this.queuedClicks = [];
    this.resetCombo();
    if (this.gameState.gameMode === 'blitz' && this.blitzGameOver) {
      this.startBlitzMode();
      return;
    }
    this.gameState.restartCurrentLevel();
    this.sceneManager.setupBoard(this.gameState.bottles, this.gameState.selectedSkin, this.getBoardOptions());
    this.uiManager.updateHUD();
  }

  cycleBackground() {
    const theme = this.sceneManager.backgroundManager.nextTheme(
      this.sceneManager.scene,
      this.sceneManager.lights
    );
    this.sceneManager.applyStudioEnvironment(theme);
  }

  toggleColorblindMode() {
    this.gameState.colorblindMode = !this.gameState.colorblindMode;
    this.gameState.saveProgress();
    this.sceneManager.setColorblindMode(this.gameState.colorblindMode);
    this.uiManager.syncColorblindButton();
    this.sound.playSelect();
    this.haptic.tap();
    this.uiManager.showToast(this.gameState.colorblindMode ? '◈ Colorblind symbols ON' : '◈ Colorblind symbols OFF', 1800);
  }

  handleSkinChange(skin) {
    if (this.gameState.isPouring) return;
    this.sceneManager.setupBoard(this.gameState.bottles, skin, this.getBoardOptions());
  }

  handleThemeChange(theme) {
    this.gameState.applyThemeToCurrentBoard(theme);
    this.gameState.bottles.forEach((bottle, idx) => {
      this.sceneManager.updateBottleLiquid(idx, bottle);
    });
  }

  setupPointerEvents() {
    const dom = this.sceneManager.renderer.domElement;

    const getCoords = (e) => ({
      x: e.clientX ?? (e.touches && e.touches[0].clientX),
      y: e.clientY ?? (e.touches && e.touches[0].clientY)
    });

    const onPointerDown = (e) => {
      if (this.isAutoSolving || this.gameState.isLevelWon) return;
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

      if (hitIndex === null) return;

      const bottleData = this.gameState.bottles[hitIndex];
      const canStartDrag =
        !this.gameState.lockedBottles.has(hitIndex) &&
        bottleData.length > 0 &&
        !this.gameState.isBottleComplete(bottleData);

      this.dragState = {
        index: hitIndex,
        startX: x,
        startY: y,
        isDragging: false,
        canStartDrag
      };
    };

    const onPointerMove = (e) => {
      if (!this.dragState || this.gameState.isPouring || this.isAutoSolving) return;
      const { x, y } = getCoords(e);
      if (x === undefined || y === undefined) return;

      const dist = Math.hypot(x - this.dragState.startX, y - this.dragState.startY);
      if (!this.dragState.isDragging && this.dragState.canStartDrag && dist > 14) {
        this.dragState.isDragging = true;
        this.sceneManager.startDragBottle(this.dragState.index);
      }

      if (this.dragState.isDragging) {
        const hoveredIdx = this.sceneManager.getBottleAtScreenCoords(x, y, this.dragState.index);
        const isValid = hoveredIdx !== null && this.gameState.canPour(this.dragState.index, hoveredIdx);
        this.sceneManager.updateDragBottle(x, y, hoveredIdx, isValid);
      }
    };

    const onPointerUp = (e) => {
      if (!this.dragState) return;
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
          if (targetIdx !== null && this.gameState.lockedBottles.has(targetIdx)) {
            this.handleLockedFeedback(targetIdx);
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

      const victoryOpen = this.uiManager.modalVictory.classList.contains('open');
      if (victoryOpen && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        this.uiManager.closeModal(this.uiManager.modalVictory);
        this.handleVictoryPrimaryAction();
        return;
      }

      if (document.querySelector('.modal-overlay.open')) return;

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
      } else if (key === 'c') {
        this.toggleColorblindMode();
      } else if (key === 'm') {
        const active = this.sound.toggleSound();
        this.uiManager.elBtnSound.textContent = active ? '🔊' : '🔇';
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

  handleLockedFeedback(targetIdx) {
    this.sound.playError();
    this.haptic.error();
    this.sceneManager.shakeBottle(targetIdx);
    this.uiManager.showToast('🔒 Complete any 1 bottle to unlock this flask!', 2200);
  }

  processBottleInteraction(index) {
    const res = this.gameState.handleBottleClick(index);

    if (res.action === 'locked') {
      this.handleLockedFeedback(res.target);
    } else if (res.action === 'select') {
      this.sound.playSelect();
      this.haptic.tap();
      this.sceneManager.setSelectedBottle(res.index);
    } else if (res.action === 'deselect') {
      this.sound.playSelect();
      this.sceneManager.setSelectedBottle(null);
    } else if (res.action === 'switch_select') {
      this.sound.playSelect();
      this.haptic.tap();
      this.sceneManager.setSelectedBottle(res.to);
    } else if (res.action === 'invalid') {
      this.sceneManager.setSelectedBottle(null);
      this.sound.playError();
      this.haptic.error();
      this.sceneManager.shakeBottle(res.target);
      if (res.reason === 'full') {
        this.uiManager.showToast('Bottle is already full!', 1600);
      } else if (res.reason === 'mismatch') {
        this.uiManager.showToast('Top colors do not match!', 1600);
      }
    } else if (res.action === 'pour') {
      this.executePourAnimation(res);
    }
  }

  drainQueuedClick() {
    if (this.gameState.isPouring || this.gameState.isLevelWon || this.isAutoSolving) return;
    if (this.queuedClicks.length === 0) return;
    const nextIdx = this.queuedClicks.shift();
    if (nextIdx >= 0 && nextIdx < this.gameState.bottles.length) {
      this.processBottleInteraction(nextIdx);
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
        this.sound.startPourSound(durationSec);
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
          this.sound.playComboChime(this.comboCount);
          this.uiManager.showCombo(this.comboCount);
        }

        if (result.mysteryRevealedIndex !== -1) {
          this.sound.playReveal();
          this.haptic.reveal();
        }

        if (result.isTargetComplete) {
          this.sound.playCorkPop();
          this.sound.playBottleComplete(this.comboCount);
          this.sceneManager.celebrateBottleComplete(toIdx, color.hex);
          if (this.comboCount >= 2) this.uiManager.showCombo(this.comboCount);
        }

        if (result.unlockedBottles && result.unlockedBottles.length > 0) {
          this.sound.playUnlock();
          result.unlockedBottles.forEach((idx) => this.sceneManager.unlockBottleVisual(idx));
          this.uiManager.showToast('🔓 Sealed bottle unlocked!', 2400);
        }

        this.gameState.isPouring = false;
        this.uiManager.updateHUD();

        if (result.isLevelWon) {
          this.queuedClicks = [];
          if (this.gameState.gameMode === 'blitz') {
            this.blitzTimeLeft += 15;
            this.uiManager.setBlitzTimer(this.blitzTimeLeft);
            this.uiManager.showToast(`⚡ Board Cleared! +15s • Score: ${this.gameState.blitzScore}`, 1600);
            setTimeout(() => {
              if (this.gameState.gameMode === 'blitz' && !this.blitzGameOver) {
                this.gameState.startChallengeMode('blitz', this.gameState.blitzStage + 1);
                this.sceneManager.setupBoard(this.gameState.bottles, this.gameState.selectedSkin, this.getBoardOptions());
                this.uiManager.updateHUD();
              }
            }, 650);
          } else {
            const stars = this.gameState.calculateStars();
            setTimeout(() => {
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
      if (undoneMove.unlockedBottles && undoneMove.unlockedBottles.length > 0) {
        undoneMove.unlockedBottles.forEach((idx) => this.sceneManager.setBottleLocked(idx, true));
      }
      this.sceneManager.setSelectedBottle(null);
      this.uiManager.updateHUD();
    }
  }

  handleAddExtraBottle() {
    if (!this.gameState.canAddExtraBottle()) {
      this.sound.playError();
      return;
    }

    const added = this.gameState.addExtraBottle();
    if (added) {
      this.sound.playSelect();
      this.haptic.tap();
      this.sceneManager.setupBoard(this.gameState.bottles, this.gameState.selectedSkin, this.getBoardOptions());
      this.uiManager.updateHUD();
    }
  }

  handleHint() {
    if (this.gameState.isPouring || this.gameState.isLevelWon || this.isAutoSolving) return;

    const path = LevelGenerator.solve(
      this.gameState.bottles,
      this.gameState.bottleCapacity,
      8000,
      this.gameState.lockedBottles
    );
    if (path && path.length > 0) {
      const nextMove = path[0];
      this.sound.playSelect();
      this.haptic.tap();
      this.sceneManager.highlightHint(nextMove.from, nextMove.to);
    } else {
      this.sound.playError();
      this.haptic.error();
      this.uiManager.showToast('No forward move found — try Undo, +1 Bottle, or Restart!');
      this.uiManager.openModal(this.uiManager.modalGiveUp);
    }
  }

  handleAutoSolve() {
    if (this.isAutoSolving || this.gameState.isPouring) return;

    const path = LevelGenerator.solve(
      this.gameState.bottles,
      this.gameState.bottleCapacity,
      8000,
      this.gameState.lockedBottles
    );
    if (!path || path.length === 0) {
      this.sound.playError();
      this.uiManager.showToast('Current board has no forward path. Try Restart or +1 Bottle!');
      return;
    }

    this.cancelAutoSolve();
    const runId = this.autoSolveRunId;
    this.isAutoSolving = true;
    let stepIndex = 0;

    const executeNextStep = () => {
      if (runId !== this.autoSolveRunId || stepIndex >= path.length || this.gameState.isLevelWon) {
        if (runId === this.autoSolveRunId) this.isAutoSolving = false;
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
    if (this.gameState.gameMode !== 'campaign') return;
    this.cancelAutoSolve();
    this.gameState.skipLevel();
    this.loadLevel(this.gameState.currentLevel);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__game = new AquaSortGame();
});
