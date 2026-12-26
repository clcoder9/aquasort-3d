// UI Controller for AquaSort 3D: HUD, Modals, Live SVG Shop Previews, Next-Level Preview, Combos & Challenges

import confetti from 'canvas-confetti';
import { LevelGenerator, PALETTES } from '../game/LevelGenerator.js';
import { StoryManager } from '../story/StoryManager.js';

const ROMAN_NUMERALS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

function toRoman(num) {
  return ROMAN_NUMERALS[num] || String(num);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const SKIN_SVGS = {
  classic: `<svg width="36" height="52" viewBox="0 0 36 52" fill="none">
    <path d="M12 4H24V12L26 16V44C26 46.8 23.8 49 21 49H15C12.2 49 10 46.8 10 44V16L12 12V4Z" fill="rgba(226,232,240,0.2)" stroke="#e2e8f0" stroke-width="2"/>
    <rect x="12" y="34" width="12" height="12" rx="2" fill="#38bdf8"/>
    <rect x="12" y="23" width="12" height="11" fill="#ec4899"/>
    <line x1="9" y1="4" x2="27" y2="4" stroke="#f8fafc" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`,
  flask: `<svg width="46" height="52" viewBox="0 0 46 52" fill="none">
    <path d="M18 4H28V16L39 42C40.2 45 38 49 34.5 49H11.5C8 49 5.8 45 7 42L18 16V4Z" fill="rgba(226,232,240,0.2)" stroke="#e2e8f0" stroke-width="2"/>
    <path d="M12.5 34H33.5L37 42C37.7 43.8 36.4 47 34 47H12C9.6 47 8.3 43.8 9 42L12.5 34Z" fill="#10b981"/>
    <path d="M16 25H30L33.5 34H12.5L16 25Z" fill="#f59e0b"/>
    <line x1="15" y1="4" x2="31" y2="4" stroke="#f8fafc" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`,
  potion: `<svg width="46" height="52" viewBox="0 0 46 52" fill="none">
    <path d="M18 4H28V15C35.2 17.5 40 24.4 40 32C40 41.4 32.4 49 23 49C13.6 49 6 41.4 6 32C6 24.4 10.8 17.5 18 15V4Z" fill="rgba(226,232,240,0.2)" stroke="#e2e8f0" stroke-width="2"/>
    <path d="M9 32H37C37 40 31 46.5 23 46.5C15 46.5 9 40 9 32Z" fill="#8b5cf6"/>
    <path d="M11 25H35C36.3 27 37 29.4 37 32H9C9 29.4 9.7 27 11 25Z" fill="#f43f5e"/>
    <line x1="15" y1="4" x2="31" y2="4" stroke="#f8fafc" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`,
  decanter: `<svg width="42" height="52" viewBox="0 0 42 52" fill="none">
    <polygon points="15,4 27,4 27,13 33,19 32,46 21,49 10,46 9,19 15,13" fill="rgba(226,232,240,0.2)" stroke="#e2e8f0" stroke-width="2"/>
    <polygon points="11,33 31,33 30.5,45 21,47.5 11.5,45" fill="#eab308"/>
    <polygon points="10.5,24 31.5,24 31,33 11,33" fill="#06b6d4"/>
    <line x1="13" y1="4" x2="29" y2="4" stroke="#f8fafc" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`,
  chalice: `<svg width="44" height="52" viewBox="0 0 44 52" fill="none">
    <path d="M13 4H31L33 14C34 23 30 30 24.5 32.5V43L32 47V49H12V47L19.5 43V32.5C14 30 10 23 11 14L13 4Z" fill="rgba(226,232,240,0.2)" stroke="#e2e8f0" stroke-width="2"/>
    <path d="M12.5 22H31.5C30.8 27 27.6 31 22 31C16.4 31 13.2 27 12.5 22Z" fill="#0ea5e9"/>
    <path d="M13.5 15H30.5L31.5 22H12.5L13.5 15Z" fill="#f43f5e"/>
    <line x1="11" y1="4" x2="33" y2="4" stroke="#f8fafc" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`
};

export class UIManager {
  constructor(gameState, soundManager, hapticManager, callbacks) {
    this.state = gameState;
    this.sound = soundManager;
    this.haptic = hapticManager;
    this.callbacks = callbacks;

    this.levelSelectPage = 0;
    this.levelsPerPage = 25;
    this.selectedJournalChapter = 1;
    this.selectedJournalVolume = 1;
    this.toastTimer = null;
    this.comboTimer = null;
    this.blitzSecondsLeft = null;

    this.initElements();
    this.attachEventListeners();
    this.elBtnSound.textContent = this.sound.isMuted ? '🔇' : '🔊';
    this.updateHUD();
  }

  initElements() {
    this.elLevelTitle = document.getElementById('level-title');
    this.elLevelSub = document.getElementById('level-sub');
    this.elStarsCount = document.getElementById('stars-count');
    this.elExtraBottleTag = document.getElementById('extra-bottle-tag');
    this.elBtnUndo = document.getElementById('btn-undo');
    this.elBtnExtraBottle = document.getElementById('btn-extra-bottle');
    this.elBtnGiveUp = document.getElementById('btn-give-up');
    this.elBtnQuickFinish = document.getElementById('btn-quick-finish');
    this.elBtnSound = document.getElementById('btn-sound');
    this.elBtnBg = document.getElementById('btn-bg');
    this.elBtnJournal = document.getElementById('btn-journal');
    this.elJournalUnreadDot = document.getElementById('journal-unread-dot');
    this.elBtnSettings = document.getElementById('btn-settings');
    this.elComboBadge = document.getElementById('combo-badge');

    this.modalVictory = document.getElementById('modal-victory');
    this.modalLevels = document.getElementById('modal-levels');
    this.modalShop = document.getElementById('modal-shop');
    this.modalDaily = document.getElementById('modal-daily');
    this.modalGiveUp = document.getElementById('modal-giveup');
    this.modalJournal = document.getElementById('modal-journal');
    this.modalSettings = document.getElementById('modal-settings');

    this.elVictoryTitle = this.modalVictory.querySelector('.modal-title');
    this.elVictoryStars = document.getElementById('victory-stars-container');
    this.elVictoryBestBadge = document.getElementById('victory-best-badge');
    this.elVictoryStats = document.getElementById('victory-stats-text');
    this.elVictoryStoryCard = document.getElementById('victory-story-card');
    this.elVictoryNextPreview = document.getElementById('victory-next-preview');
    this.elBtnNextLevel = document.getElementById('btn-next-level');
    this.elBtnReplayLevel = document.getElementById('btn-replay-level');
    this.elBtnGiveUpSkip = document.getElementById('btn-giveup-skip');
    this.elGiveUpMessage = this.modalGiveUp.querySelector('.modal-body p');

    this.elJournalKeepsakes = document.getElementById('journal-keepsakes-shelf');
    this.elJournalKeepsakesCount = document.getElementById('journal-keepsakes-count');
    this.elJournalVolumePills = document.getElementById('journal-volume-pills');
    this.elJournalChapterPills = document.getElementById('journal-chapter-pills');
    this.elJournalShowcase = document.getElementById('journal-chapter-showcase');
    this.elJournalEntries = document.getElementById('journal-entries-list');

    this.elSettingAudio = document.getElementById('setting-audio-toggle');
    this.elSettingSyncBg = document.getElementById('setting-sync-bg-toggle');
    this.elSettingsSummary = document.getElementById('settings-summary-grid');
    this.elBtnResetRequest = document.getElementById('btn-reset-request');
    this.elResetConfirmBox = document.getElementById('reset-confirm-box');
    this.elBtnResetCancel = document.getElementById('btn-reset-cancel');
    this.elBtnResetConfirm = document.getElementById('btn-reset-confirm');

    this.elLevelGrid = document.getElementById('level-grid-container');
    this.elPaginationLabel = document.getElementById('pagination-label');
    this.elSkinsGrid = document.getElementById('skins-grid');
    this.elThemesGrid = document.getElementById('themes-grid');
    this.elDailyDate = document.getElementById('daily-date-label');
    this.elDailyStreak = document.getElementById('daily-streak-display');
    this.elDailyStreakPips = document.getElementById('daily-streak-pips');
    this.elBtnStartDaily = document.getElementById('btn-start-daily');
    this.elBlitzBest = document.getElementById('blitz-best-label');
  }

  attachEventListeners() {
    document.getElementById('btn-levels').addEventListener('click', () => {
      this.sound.playUIClick();
      this.openLevelSelect();
    });

    if (this.elBtnJournal) {
      this.elBtnJournal.addEventListener('click', () => {
        this.sound.playUIClick();
        this.openJournal();
      });
    }

    document.getElementById('btn-shop').addEventListener('click', () => {
      this.sound.playUIClick();
      this.openShop();
    });

    document.getElementById('btn-daily').addEventListener('click', () => {
      this.sound.playUIClick();
      this.openDailyModal();
    });

    if (this.elBtnSettings) {
      this.elBtnSettings.addEventListener('click', () => {
        this.sound.playUIClick();
        this.openSettings();
      });
    }

    this.elBtnSound.addEventListener('click', () => {
      const active = this.sound.toggleSound();
      this.elBtnSound.textContent = active ? '🔊' : '🔇';
      if (this.elSettingAudio) this.elSettingAudio.checked = active;
      this.haptic.tap();
    });

    if (this.elSettingAudio) {
      this.elSettingAudio.addEventListener('change', () => {
        const shouldBeActive = this.elSettingAudio.checked;
        if (shouldBeActive === this.sound.isMuted) {
          const active = this.sound.toggleSound();
          this.elBtnSound.textContent = active ? '🔊' : '🔇';
          this.elSettingAudio.checked = active;
        }
        this.haptic.tap();
      });
    }

    if (this.elSettingSyncBg) {
      this.elSettingSyncBg.addEventListener('change', () => {
        const enabled = this.elSettingSyncBg.checked;
        this.sound.playUIClick();
        this.haptic.tap();
        if (this.callbacks.onSyncBackgroundToggle) {
          this.callbacks.onSyncBackgroundToggle(enabled);
        }
      });
    }

    if (this.modalSettings) {
      this.modalSettings.addEventListener('close', () => {
        if (this.elResetConfirmBox) this.elResetConfirmBox.hidden = true;
      });
    }

    if (this.elBtnResetRequest && this.elResetConfirmBox) {
      this.elBtnResetRequest.addEventListener('click', () => {
        this.sound.playUIClick();
        this.elResetConfirmBox.hidden = false;
      });
    }

    if (this.elBtnResetCancel && this.elResetConfirmBox) {
      this.elBtnResetCancel.addEventListener('click', () => {
        this.sound.playUIClick();
        this.elResetConfirmBox.hidden = true;
      });
    }

    if (this.elBtnResetConfirm) {
      this.elBtnResetConfirm.addEventListener('click', () => {
        this.sound.playUIClick();
        this.haptic.tap();
        if (this.elResetConfirmBox) this.elResetConfirmBox.hidden = true;
        this.closeModal(this.modalSettings);
        if (this.callbacks.onResetProgress) this.callbacks.onResetProgress();
      });
    }

    this.elBtnBg.addEventListener('click', () => {
      this.sound.playUIClick();
      this.haptic.tap();
      if (this.callbacks.onBgChange) this.callbacks.onBgChange();
    });

    this.elBtnUndo.addEventListener('click', () => {
      if (this.callbacks.onUndo) this.callbacks.onUndo();
    });

    this.elBtnExtraBottle.addEventListener('click', () => {
      if (this.callbacks.onAddExtraBottle) this.callbacks.onAddExtraBottle();
    });

    document.getElementById('btn-hint').addEventListener('click', () => {
      if (this.callbacks.onHint) this.callbacks.onHint();
    });

    document.getElementById('btn-give-up').addEventListener('click', () => {
      this.sound.playUIClick();
      this.openGiveUpModal();
    });

    if (this.elBtnQuickFinish) {
      this.elBtnQuickFinish.addEventListener('click', () => {
        if (this.callbacks.onQuickFinish) this.callbacks.onQuickFinish();
      });
    }

    document.querySelectorAll('.modal-close-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const modalId = e.currentTarget.getAttribute('data-close');
        this.closeModal(document.getElementById(modalId));
      });
    });

    // Prevent Escape from closing the Victory modal directly
    this.modalVictory.addEventListener('cancel', (e) => {
      e.preventDefault();
    });

    // Light-dismiss fallback for browsers without <dialog closedby> support (e.g. Safari)
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e, dialog) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
        let pressedOutside = false;
        dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, dialog); });
        dialog.addEventListener('pointerup', (e) => {
          if (pressedOutside && outside(e, dialog)) dialog.close();
        });
      }
    }

    document.getElementById('btn-page-prev').addEventListener('click', () => {
      if (this.levelSelectPage > 0) {
        this.levelSelectPage--;
        this.renderLevelGrid();
      }
    });

    document.getElementById('btn-page-next').addEventListener('click', () => {
      const maxPages = Math.ceil(1000 / this.levelsPerPage);
      if (this.levelSelectPage < maxPages - 1) {
        this.levelSelectPage++;
        this.renderLevelGrid();
      }
    });

    this.elBtnNextLevel.addEventListener('click', () => {
      this.closeModal(this.modalVictory);
      if (this.callbacks.onNextLevel) this.callbacks.onNextLevel();
    });

    this.elBtnReplayLevel.addEventListener('click', () => {
      this.closeModal(this.modalVictory);
      if (this.callbacks.onRestart) this.callbacks.onRestart();
    });

    document.getElementById('btn-giveup-restart').addEventListener('click', () => {
      this.closeModal(this.modalGiveUp);
      if (this.callbacks.onRestart) this.callbacks.onRestart();
    });

    document.getElementById('btn-giveup-autosolve').addEventListener('click', () => {
      this.closeModal(this.modalGiveUp);
      if (this.callbacks.onAutoSolve) this.callbacks.onAutoSolve();
    });

    document.getElementById('btn-giveup-skip').addEventListener('click', () => {
      this.closeModal(this.modalGiveUp);
      if (this.callbacks.onSkipLevel) this.callbacks.onSkipLevel();
    });

    document.getElementById('btn-start-daily').addEventListener('click', () => {
      this.closeModal(this.modalDaily);
      if (this.callbacks.onStartDaily) this.callbacks.onStartDaily();
    });

    const btnBlitz = document.getElementById('btn-mode-blitz');
    if (btnBlitz) {
      btnBlitz.addEventListener('click', () => {
        this.closeModal(this.modalDaily);
        if (this.callbacks.onStartBlitz) this.callbacks.onStartBlitz();
      });
    }

    const btnLocked = document.getElementById('btn-mode-locked');
    if (btnLocked) {
      btnLocked.addEventListener('click', () => {
        this.closeModal(this.modalDaily);
        if (this.callbacks.onStartChallenge) this.callbacks.onStartChallenge('locked');
      });
    }

    const btnTall = document.getElementById('btn-mode-tall');
    if (btnTall) {
      btnTall.addEventListener('click', () => {
        this.closeModal(this.modalDaily);
        if (this.callbacks.onStartChallenge) this.callbacks.onStartChallenge('tall');
      });
    }

    const btnColorTarget = document.getElementById('btn-mode-colortarget');
    if (btnColorTarget) {
      btnColorTarget.addEventListener('click', () => {
        this.closeModal(this.modalDaily);
        if (this.callbacks.onStartChallenge) this.callbacks.onStartChallenge('colortarget');
      });
    }
  }

  openModal(modal) {
    if (modal === this.modalGiveUp && this.elBtnGiveUpSkip) {
      this.elBtnGiveUpSkip.style.display = this.state.gameMode === 'campaign' ? '' : 'none';
    }
    if (modal && !modal.open) modal.showModal();
  }

  openGiveUpModal(customMessage) {
    if (this.elGiveUpMessage) {
      this.elGiveUpMessage.textContent = customMessage
        || 'Every level is 100% mathematically solvable, but sometimes a fresh perspective helps!';
    }
    this.openModal(this.modalGiveUp);
  }

  closeModal(modal) {
    if (modal && modal.open) modal.close();
  }

  setDeadlockState(isDeadlocked) {
    const undoAvailable = this.state.undoStack.length > 0;
    const extraAvailable = this.state.maxExtraBottles - this.state.extraBottlesUsed > 0;
    this.elBtnUndo.classList.toggle('deadlock-pulse', Boolean(isDeadlocked && undoAvailable));
    this.elBtnExtraBottle.classList.toggle('deadlock-pulse', Boolean(isDeadlocked && extraAvailable));
    if (this.elBtnGiveUp) {
      this.elBtnGiveUp.classList.toggle('deadlock-pulse', Boolean(isDeadlocked && !undoAvailable && !extraAvailable));
    }
  }

  setQuickFinishVisible(visible) {
    if (this.elBtnQuickFinish) {
      this.elBtnQuickFinish.hidden = !visible;
    }
  }

  showToast(message, durationMs = 2600) {
    let toast = document.getElementById('game-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'game-toast';
      toast.className = 'game-toast';
      document.getElementById('app').appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, durationMs);
  }

  showCombo(comboCount) {
    if (!this.elComboBadge || comboCount < 2) return;
    let label = `🔥 Combo ×${comboCount}!`;
    if (comboCount >= 5) label = `⚡ On Fire ×${comboCount}!`;
    else if (comboCount >= 3) label = `✨ Flow ×${comboCount}!`;
    this.elComboBadge.textContent = label;
    this.elComboBadge.classList.remove('show');
    void this.elComboBadge.offsetWidth;
    this.elComboBadge.classList.add('show');
    clearTimeout(this.comboTimer);
    this.comboTimer = setTimeout(() => {
      this.elComboBadge.classList.remove('show');
    }, 1500);
  }

  setBlitzTimer(secondsLeft) {
    this.blitzSecondsLeft = secondsLeft;
    this.updateHUD();
  }

  updateHUD() {
    this.elLevelSub.classList.remove('blitz-urgent');

    const projStars = this.state.calculateStars();
    const starGauge = `${'★'.repeat(projStars)}${'☆'.repeat(3 - projStars)}`;

    if (this.state.gameMode === 'blitz') {
      const secs = Math.max(0, Math.ceil(this.blitzSecondsLeft ?? 0));
      const mm = Math.floor(secs / 60);
      const ss = String(secs % 60).padStart(2, '0');
      this.elLevelTitle.textContent = `⚡ Blitz • Solved: ${this.state.blitzScore}`;
      this.elLevelSub.textContent = `Time: ${mm}:${ss} • Best: ${this.state.blitzBestScore}`;
      if (secs <= 15) this.elLevelSub.classList.add('blitz-urgent');
    } else if (this.state.gameMode === 'tall') {
      this.elLevelTitle.textContent = `🧪 Tall Carafes #${this.state.challengeStage + 1}`;
      this.elLevelSub.textContent = `5-Layer • Moves: ${this.state.movesCount}/${this.state.parMoves} • ${starGauge}`;
    } else if (this.state.gameMode === 'locked') {
      this.elLevelTitle.textContent = `🔒 Locked #${this.state.challengeStage + 1}`;
      const lockStatus = this.state.lockedBottles.size > 0 ? 'Locked' : 'Unlocked';
      this.elLevelSub.textContent = `${lockStatus} • Moves: ${this.state.movesCount}/${this.state.parMoves} • ${starGauge}`;
    } else if (this.state.gameMode === 'colortarget') {
      this.elLevelTitle.textContent = `🎯 Color Target #${this.state.challengeStage + 1}`;
      this.elLevelSub.textContent = `Moves: ${this.state.movesCount}/${this.state.parMoves} • ${starGauge}`;
    } else if (this.state.isDailyMode) {
      this.elLevelTitle.textContent = `Daily Challenge`;
      const tags = [];
      if (this.state.bottleCapacity === 5) tags.push('5L');
      if (this.state.lockedBottles.size > 0) tags.push('🔒');
      if (this.state.bottleColorTargets && this.state.bottleColorTargets.size > 0) tags.push('🎯');
      const prefix = tags.length > 0 ? `${tags.join(' ')} • ` : '';
      this.elLevelSub.textContent = `${prefix}Moves: ${this.state.movesCount}/${this.state.parMoves} • ${starGauge}`;
    } else {
      const tags = [];
      if (this.state.bottleCapacity === 5) tags.push('5L');
      if (this.state.lockedBottles.size > 0) tags.push('🔒');
      if (this.state.bottleColorTargets && this.state.bottleColorTargets.size > 0) tags.push('🎯');
      const prefix = tags.length > 0 ? `${tags.join(' ')} • ` : '';
      this.elLevelTitle.textContent = `Level ${this.state.currentLevel}`;
      this.elLevelSub.textContent = `${prefix}Moves: ${this.state.movesCount}/${this.state.parMoves} • ${starGauge}`;
    }

    this.elStarsCount.textContent = this.state.totalStars;

    if (this.elJournalUnreadDot) {
      const unread = typeof this.state.hasUnreadStory === 'function' ? this.state.hasUnreadStory() : false;
      this.elJournalUnreadDot.hidden = !unread;
    }

    if (this.state.undoStack.length === 0 || this.state.isPouring) {
      this.elBtnUndo.classList.add('disabled');
    } else {
      this.elBtnUndo.classList.remove('disabled');
    }

    const remainingBottles = this.state.maxExtraBottles - this.state.extraBottlesUsed;
    this.elExtraBottleTag.textContent = `${remainingBottles} Left`;
    if (remainingBottles <= 0 || this.state.isPouring) {
      this.elBtnExtraBottle.classList.add('disabled');
    } else {
      this.elBtnExtraBottle.classList.remove('disabled');
    }
  }

  buildPostcardHtml(chapter, completedSteps, justRevealedStep = null, isLarge = false) {
    const completedCount = completedSteps ? completedSteps.size : 0;
    const slices = Array.from({ length: StoryManager.CHAPTER_SIZE }, (_, i) => {
      const s = i + 1;
      const revealed = completedSteps && completedSteps.has(s);
      const just = justRevealedStep === s;
      return `<div class="postcard-slice ${revealed ? 'revealed' : ''} ${just ? 'just-revealed' : ''}"></div>`;
    }).join('');

    const bgUrl = escapeHtml(chapter.backgroundImage);
    const volLabel = chapter.volumeNumber ? `Vol. ${toRoman(chapter.volumeNumber)} • Ch. ${chapter.chapterNumber}` : `Chapter ${chapter.chapterNumber}`;
    return `
      <div class="story-postcard ${isLarge ? 'large' : ''}" style="background-image: url('${bgUrl}')">
        <div class="postcard-slices">${slices}</div>
        <div class="postcard-overlay">
          <div class="postcard-top-row">
            <span class="postcard-pill">${volLabel}</span>
            <span class="postcard-pill">${completedCount}/${StoryManager.CHAPTER_SIZE}</span>
          </div>
          <div class="postcard-title">${escapeHtml(chapter.title)}</div>
        </div>
      </div>
    `;
  }

  renderVictoryStoryCard() {
    if (!this.elVictoryStoryCard) return;
    if (this.state.gameMode !== 'campaign') {
      this.elVictoryStoryCard.hidden = true;
      this.elVictoryStoryCard.innerHTML = '';
      return;
    }

    const levelNum = this.state.currentLevel;
    const info = StoryManager.getEntryForLevel(levelNum);
    const { chapter, entry, step, isChapterFinale, nextLevelNum, nextChapterPreview } = info;
    const completedSet = this.state.getCompletedLevelsSet();
    const progress = StoryManager.getChapterProgress(chapter.chapterNumber, completedSet);

    const keepsakeHtml = isChapterFinale
      ? `
        <div class="keepsake-earned-banner">
          <span class="keepsake-earned-icon">${escapeHtml(chapter.keepsake.icon)}</span>
          <div>
            <div class="keepsake-earned-title">Keepsake Earned: ${escapeHtml(chapter.keepsake.name)}</div>
            <div class="keepsake-earned-desc">${escapeHtml(chapter.keepsake.description)}</div>
          </div>
        </div>
      `
      : '';

    const teaserLabel = isChapterFinale && nextChapterPreview
      ? `Up Next — Chapter ${nextChapterPreview.chapterNumber}: ${escapeHtml(nextChapterPreview.title)}`
      : (nextLevelNum ? `Next (Level ${nextLevelNum}): ${escapeHtml(entry.nextTeaser)}` : escapeHtml(entry.nextTeaser));

    this.elVictoryStoryCard.innerHTML = `
      ${this.buildPostcardHtml(chapter, progress.completedSteps, step, false)}
      <div class="victory-story-content">
        <div class="story-elixir-row">
          <span class="story-elixir-badge">🧪 Brewed: ${escapeHtml(entry.elixir)}</span>
          <button id="btn-victory-read-journal" type="button" class="story-link-btn">📖 Read Journal</button>
        </div>
        <p class="story-entry-text">${escapeHtml(entry.entry)}</p>
        ${keepsakeHtml}
        <div class="story-teaser-box">✨ ${teaserLabel}</div>
      </div>
    `;
    this.elVictoryStoryCard.hidden = false;

    const btnRead = document.getElementById('btn-victory-read-journal');
    if (btnRead) {
      btnRead.addEventListener('click', () => {
        this.sound.playUIClick();
        this.closeModal(this.modalVictory);
        this.openJournal(chapter.chapterNumber);
      });
    }
  }

  renderNextLevelPreview() {
    if (!this.elVictoryNextPreview) return;
    if (this.state.gameMode !== 'campaign') {
      this.elVictoryNextPreview.classList.remove('visible');
      this.elVictoryNextPreview.innerHTML = '';
      return;
    }

    const nextLvl = Math.min(1000, this.state.currentLevel + 1);
    const cfg = LevelGenerator.getLevelConfig(nextLvl);
    const tags = [`${cfg.colorCount} Colors`, `${cfg.totalBottles} Bottles`];
    const specialTags = [];
    if (cfg.capacity === 5) specialTags.push('🧪 5-Layer Tall');
    if (cfg.lockedCount > 0) specialTags.push('🔒 Locked Bottle');
    if (cfg.colorTargetCount > 0) specialTags.push('🎯 Color Target');
    if (cfg.mysteryMax > 0) specialTags.push('❓ Mystery Layers');

    this.elVictoryNextPreview.innerHTML = `
      <div class="next-preview-title">Up Next: Level ${nextLvl}</div>
      <div class="next-preview-tags">
        ${tags.map((t) => `<span class="preview-tag">${t}</span>`).join('')}
        ${specialTags.map((t) => `<span class="preview-tag special">${t}</span>`).join('')}
      </div>
    `;
    this.elVictoryNextPreview.classList.add('visible');
  }

  showVictory(starsEarned) {
    this.sound.playVictory(starsEarned);
    this.haptic.victory();
    this.setQuickFinishVisible(false);
    this.setDeadlockState(false);

    const reducedMotion = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
    if (!reducedMotion) {
      confetti({
        particleCount: 85,
        spread: 72,
        origin: { y: 0.6 }
      });
    }

    if (this.elVictoryTitle) {
      this.elVictoryTitle.textContent = this.state.gameMode === 'campaign'
        ? 'Level Completed! 🎉'
        : this.state.gameMode === 'tall'
          ? 'Tall Carafes Cleared! 🧪'
          : this.state.gameMode === 'locked'
            ? 'Lock Cracked & Cleared! 🔓'
            : this.state.gameMode === 'colortarget'
              ? 'Target Matched & Cleared! 🎯'
              : 'Daily Challenge Complete! 🎉';
    }

    if (this.elVictoryBestBadge) {
      this.elVictoryBestBadge.hidden = !this.state.lastMoveWasNewBest;
    }

    let starsHtml = '';
    for (let i = 1; i <= 3; i++) {
      if (i <= starsEarned) {
        starsHtml += `<span class="star-filled" style="animation-delay: ${(i - 1) * 0.15}s">⭐</span>`;
      } else {
        starsHtml += `<span class="star-empty">★</span>`;
      }
    }
    this.elVictoryStars.innerHTML = starsHtml;

    const penaltyNote = this.state.extraBottlesUsed > 0
      ? ` (${this.state.extraBottlesUsed} helper bottle${this.state.extraBottlesUsed > 1 ? 's' : ''} used)`
      : '';
    const bonusNote = (this.state.isDailyMode && this.state.lastDailyBonusEarned)
      ? ' • +3 Daily Bonus Stars!'
      : '';
    this.elVictoryStats.textContent = `Completed in ${this.state.movesCount} moves (Par: ${this.state.parMoves})${penaltyNote}${bonusNote}`;

    this.renderVictoryStoryCard();
    this.renderNextLevelPreview();

    if (this.elBtnNextLevel) {
      if (this.state.gameMode === 'daily') {
        this.elBtnNextLevel.textContent = `Back to Level ${this.state.currentLevel}`;
      } else if (this.state.gameMode === 'tall') {
        this.elBtnNextLevel.textContent = 'Next Tall Puzzle ➔';
      } else if (this.state.gameMode === 'locked') {
        this.elBtnNextLevel.textContent = 'Next Locked Puzzle ➔';
      } else if (this.state.gameMode === 'colortarget') {
        this.elBtnNextLevel.textContent = 'Next Target Puzzle ➔';
      } else {
        this.elBtnNextLevel.textContent = 'Next Level ➔';
      }
    }
    if (this.elBtnReplayLevel) {
      this.elBtnReplayLevel.textContent = 'Replay';
    }

    this.openModal(this.modalVictory);
    this.updateHUD();
  }

  showBlitzSummary(score, bestScore) {
    const blitzStars = score >= 5 ? 3 : score >= 2 ? 2 : 1;
    this.sound.playVictory(blitzStars);
    this.haptic.victory();
    this.setQuickFinishVisible(false);
    this.setDeadlockState(false);
    if (this.elVictoryTitle) this.elVictoryTitle.textContent = '⚡ Time Up!';
    if (this.elVictoryBestBadge) this.elVictoryBestBadge.hidden = true;
    const stars = score >= 5 ? 3 : score >= 2 ? 2 : score >= 1 ? 1 : 0;
    let starsHtml = '';
    for (let i = 1; i <= 3; i++) {
      starsHtml += i <= stars
        ? `<span class="star-filled" style="animation-delay: ${(i - 1) * 0.12}s">⭐</span>`
        : `<span class="star-empty">★</span>`;
    }
    this.elVictoryStars.innerHTML = starsHtml;
    this.elVictoryStats.textContent = `Solved ${score} board${score === 1 ? '' : 's'}! Best: ${bestScore}`;
    if (this.elVictoryStoryCard) {
      this.elVictoryStoryCard.hidden = true;
      this.elVictoryStoryCard.innerHTML = '';
    }
    if (this.elVictoryNextPreview) this.elVictoryNextPreview.classList.remove('visible');
    if (this.elBtnNextLevel) this.elBtnNextLevel.textContent = `Back to Level ${this.state.currentLevel}`;
    if (this.elBtnReplayLevel) this.elBtnReplayLevel.textContent = 'Play Blitz Again';
    this.openModal(this.modalVictory);
    this.updateHUD();
  }

  openLevelSelect() {
    this.levelSelectPage = Math.floor((this.state.currentLevel - 1) / this.levelsPerPage);
    this.renderLevelGrid();
    this.openModal(this.modalLevels);
  }

  renderLevelGrid() {
    const start = this.levelSelectPage * this.levelsPerPage + 1;
    const end = Math.min(1000, start + this.levelsPerPage - 1);
    this.elPaginationLabel.textContent = `Levels ${start} - ${end}`;

    this.elLevelGrid.innerHTML = '';
    for (let lvl = start; lvl <= end; lvl++) {
      const btn = document.createElement('button');
      btn.className = 'level-card-btn';

      const isCurrent = lvl === this.state.currentLevel && this.state.gameMode === 'campaign';
      const isLocked = lvl > this.state.unlockedLevel;

      if (isCurrent) btn.classList.add('current');
      if (isLocked) btn.classList.add('locked');

      const stars = this.state.levelStars[lvl] || 0;
      let starStr = '';
      if (isLocked) {
        starStr = '🔒';
      } else if (stars > 0) {
        starStr = '★'.repeat(stars);
      } else {
        starStr = '---';
      }

      const bestMoves = this.state.levelMoves[lvl];
      const movesHtml = (!isLocked && bestMoves !== undefined)
        ? `<span class="level-moves-mini">${bestMoves}m</span>`
        : '';

      btn.innerHTML = `
        <span class="level-num">${lvl}</span>
        <span class="level-stars-mini">${starStr}</span>
        ${movesHtml}
      `;

      if (!isLocked) {
        btn.addEventListener('click', () => {
          this.sound.playUIClick();
          this.closeModal(this.modalLevels);
          if (this.callbacks.onSelectLevel) this.callbacks.onSelectLevel(lvl);
        });
      }

      this.elLevelGrid.appendChild(btn);
    }
  }

  openShop() {
    this.renderShop();
    this.openModal(this.modalShop);
  }

  renderShop() {
    const skins = [
      { id: 'classic', name: 'Classic Vial', req: 0, desc: 'Precision chemistry tube' },
      { id: 'flask', name: 'Erlenmeyer Flask', req: 15, desc: 'Conical alchemical glass' },
      { id: 'potion', name: 'Potion Orb', req: 45, desc: 'Spherical mystic bottle' },
      { id: 'decanter', name: 'Crystal Decanter', req: 90, desc: 'Faceted geometric luxury' },
      {
        id: 'chalice',
        name: 'Royal Chalice',
        req: 120,
        desc: 'Sculpted goblet • Blitz reward',
        reqLabel: '⚡ Blitz 3 or ⭐ 120',
        pct: Math.min(100, Math.round(Math.max(this.state.blitzBestScore / 3, this.state.totalStars / 120) * 100))
      }
    ];

    this.elSkinsGrid.innerHTML = '';
    skins.forEach((skin) => {
      const isUnlocked = this.state.unlockedSkins.includes(skin.id);
      const isSelected = this.state.selectedSkin === skin.id;
      const pct = skin.pct !== undefined
        ? skin.pct
        : (skin.req > 0 ? Math.min(100, Math.round((this.state.totalStars / skin.req) * 100)) : 100);
      const lockText = skin.reqLabel || `⭐ ${this.state.totalStars} / ${skin.req}`;

      const card = document.createElement('button');
      card.type = 'button';
      card.disabled = !isUnlocked;
      card.setAttribute('aria-pressed', String(isSelected));
      card.className = `unlock-card ${isSelected ? 'selected' : ''} ${!isUnlocked ? 'locked' : ''}`;
      card.innerHTML = `
        <div class="shop-svg-preview">${SKIN_SVGS[skin.id] || ''}</div>
        <div class="unlock-title">${skin.name}</div>
        <div class="unlock-desc">${isUnlocked ? (isSelected ? '✓ Equipped' : skin.desc) : lockText}</div>
        ${!isUnlocked ? `<div class="unlock-progress-wrap"><div class="unlock-progress-bar" style="width:${pct}%"></div></div>` : ''}
      `;

      if (isUnlocked) {
        card.addEventListener('click', () => {
          this.state.selectedSkin = skin.id;
          this.state.saveProgress();
          this.sound.playUIClick();
          this.renderShop();
          if (this.callbacks.onSkinChange) this.callbacks.onSkinChange(skin.id);
        });
      }

      this.elSkinsGrid.appendChild(card);
    });

    const themes = [
      { id: 'vibrant', name: 'Vibrant Jewels', req: 0, desc: 'Brilliant sapphire & ruby' },
      { id: 'apothecary', name: 'Vintage Apothecary', req: 25, desc: 'Rich earthy & botanical elixirs' },
      { id: 'pastel', name: 'Pastel Dreams', req: 60, desc: 'Soft creamy macaron tones' },
      {
        id: 'oceanic',
        name: 'Abyssal Reef',
        req: 95,
        desc: 'Bioluminescent ocean • Streak reward',
        reqLabel: '🔥 3-Day Streak or ⭐ 95',
        pct: Math.min(100, Math.round(Math.max(this.state.dailyStreak / 3, this.state.totalStars / 95) * 100))
      }
    ];

    this.elThemesGrid.innerHTML = '';
    themes.forEach((th) => {
      const isUnlocked = this.state.unlockedThemes.includes(th.id);
      const isSelected = this.state.selectedTheme === th.id;
      const pct = th.pct !== undefined
        ? th.pct
        : (th.req > 0 ? Math.min(100, Math.round((this.state.totalStars / th.req) * 100)) : 100);
      const lockText = th.reqLabel || `⭐ ${this.state.totalStars} / ${th.req}`;
      const swatches = (PALETTES[th.id] || []).slice(0, 6)
        .map((c) => `<span class="theme-swatch" style="background:${c.hex}" title="${c.name}"></span>`)
        .join('');

      const card = document.createElement('button');
      card.type = 'button';
      card.disabled = !isUnlocked;
      card.setAttribute('aria-pressed', String(isSelected));
      card.className = `unlock-card ${isSelected ? 'selected' : ''} ${!isUnlocked ? 'locked' : ''}`;
      card.innerHTML = `
        <div class="theme-swatches">${swatches}</div>
        <div class="unlock-title">${th.name}</div>
        <div class="unlock-desc">${isUnlocked ? (isSelected ? '✓ Equipped' : th.desc) : lockText}</div>
        ${!isUnlocked ? `<div class="unlock-progress-wrap"><div class="unlock-progress-bar" style="width:${pct}%"></div></div>` : ''}
      `;

      if (isUnlocked) {
        card.addEventListener('click', () => {
          this.state.selectedTheme = th.id;
          this.state.saveProgress();
          this.sound.playUIClick();
          this.renderShop();
          if (this.callbacks.onThemeChange) this.callbacks.onThemeChange(th.id);
        });
      }

      this.elThemesGrid.appendChild(card);
    });
  }

  openDailyModal() {
    const today = new Date();
    const dateStr = today.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    this.elDailyDate.textContent = dateStr;
    this.elDailyStreak.textContent = `🔥 ${this.state.dailyStreak} Day${this.state.dailyStreak === 1 ? '' : 's'}`;
    if (this.elDailyStreakPips) {
      const filled = Math.min(7, this.state.dailyStreak);
      this.elDailyStreakPips.innerHTML = Array.from({ length: 7 }, (_, i) =>
        `<span class="streak-pip ${i < filled ? 'filled' : ''}"></span>`
      ).join('');
    }
    if (this.elBlitzBest) {
      this.elBlitzBest.textContent = `Best: ${this.state.blitzBestScore} Solved`;
    }
    const dateKey = this.state.getTodayDateKey
      ? this.state.getTodayDateKey()
      : `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
    const completedToday = this.state.isDailyCompletedToday
      ? this.state.isDailyCompletedToday(dateKey)
      : (this.state.lastDailyDate === dateKey);
    if (this.elBtnStartDaily) {
      this.elBtnStartDaily.textContent = completedToday
        ? '✓ Completed Today — Replay Challenge'
        : "📅 Play Today's Challenge";
    }
    this.openModal(this.modalDaily);
  }

  openJournal(chapterNum = null) {
    if (!this.modalJournal) return;
    const activeChapter = chapterNum || StoryManager.getChapterNumberForLevel(this.state.currentLevel);
    this.selectedJournalChapter = Math.max(1, activeChapter);
    this.selectedJournalVolume = StoryManager.getVolumeNumberForChapter(this.selectedJournalChapter);
    this.state.markStoryViewed();
    this.renderJournal();
    this.updateHUD();
    this.openModal(this.modalJournal);
  }

  renderJournal() {
    if (!this.elJournalKeepsakes || !this.elJournalChapterPills || !this.elJournalShowcase || !this.elJournalEntries) {
      return;
    }

    const completedSet = this.state.getCompletedLevelsSet();
    const highestUnlockedCh = Math.max(
      StoryManager.getChapterNumberForLevel(this.state.unlockedLevel),
      StoryManager.getChapterNumberForLevel(this.state.currentLevel)
    );
    const maxVisibleCh = Math.min(StoryManager.TOTAL_CAMPAIGN_CHAPTERS, highestUnlockedCh + 1);
    const maxVisibleVol = StoryManager.getVolumeNumberForChapter(maxVisibleCh);

    if (this.selectedJournalChapter > maxVisibleCh) {
      this.selectedJournalChapter = highestUnlockedCh;
    }
    if (this.selectedJournalVolume > maxVisibleVol) {
      this.selectedJournalVolume = StoryManager.getVolumeNumberForChapter(this.selectedJournalChapter);
    }

    // 1. Collected Keepsakes Shelf & Counter
    const keepsakes = StoryManager.getCollectedKeepsakes(completedSet, highestUnlockedCh);
    if (this.elJournalKeepsakesCount) {
      this.elJournalKeepsakesCount.textContent = `${keepsakes.length} / ${StoryManager.TOTAL_CAMPAIGN_CHAPTERS}`;
    }
    if (keepsakes.length === 0) {
      this.elJournalKeepsakes.innerHTML =
        '<div class="keepsake-empty">Complete Chapter 1 (Level 10) to collect your first Keepsake!</div>';
    } else {
      this.elJournalKeepsakes.innerHTML = keepsakes
        .map(
          (k) => `
            <span class="keepsake-chip" title="Ch. ${k.chapterNumber}: ${escapeHtml(k.keepsake.description)}">
              <span>${escapeHtml(k.keepsake.icon)}</span>
              <span>${escapeHtml(k.keepsake.name)}</span>
            </span>
          `
        )
        .join('');
    }

    // 2. Volume Pills (Vol. I .. X)
    if (this.elJournalVolumePills) {
      this.elJournalVolumePills.innerHTML = '';
      for (let v = 1; v <= maxVisibleVol; v++) {
        const range = StoryManager.getChapterRangeForVolume(v);
        let doneInVol = 0;
        for (let ch = range.start; ch <= range.end; ch++) {
          if (StoryManager.getChapterProgress(ch, completedSet).isComplete) {
            doneInVol++;
          }
        }
        const isVolComplete = doneInVol === StoryManager.VOLUME_SIZE;
        const isActiveVol = v === this.selectedJournalVolume;

        const vPill = document.createElement('button');
        vPill.type = 'button';
        vPill.setAttribute('role', 'tab');
        vPill.setAttribute('aria-selected', String(isActiveVol));
        vPill.title = StoryManager.getVolumeTitle(v);
        vPill.className = `volume-pill ${isActiveVol ? 'active' : ''} ${isVolComplete ? 'complete' : ''}`;
        vPill.textContent = isVolComplete
          ? `★ Vol. ${toRoman(v)}`
          : `Vol. ${toRoman(v)} (${doneInVol}/${StoryManager.VOLUME_SIZE})`;

        vPill.addEventListener('click', () => {
          this.sound.playUIClick();
          this.selectedJournalVolume = v;
          const vRange = StoryManager.getChapterRangeForVolume(v);
          if (this.selectedJournalChapter < vRange.start || this.selectedJournalChapter > vRange.end) {
            this.selectedJournalChapter = Math.min(vRange.start, maxVisibleCh);
          }
          this.renderJournal();
        });
        this.elJournalVolumePills.appendChild(vPill);
      }
    }

    // 3. Chapter Pills (filtered to the active Volume: max 10 pills at once)
    const activeVolRange = StoryManager.getChapterRangeForVolume(this.selectedJournalVolume);
    const pillEnd = Math.min(activeVolRange.end, maxVisibleCh);
    this.elJournalChapterPills.innerHTML = '';
    for (let ch = activeVolRange.start; ch <= pillEnd; ch++) {
      const progress = StoryManager.getChapterProgress(ch, completedSet);
      const isLockedPreview = ch > highestUnlockedCh;
      const isActive = ch === this.selectedJournalChapter;

      const pill = document.createElement('button');
      pill.type = 'button';
      pill.setAttribute('role', 'tab');
      pill.setAttribute('aria-selected', String(isActive));
      pill.className = `chapter-pill ${isActive ? 'active' : ''} ${progress.isComplete ? 'complete' : ''} ${isLockedPreview ? 'locked' : ''}`;
      pill.textContent = isLockedPreview
        ? `🔒 Ch. ${ch}`
        : progress.isComplete
          ? `★ Ch. ${ch}`
          : `Ch. ${ch} (${progress.completedCount}/${progress.totalSteps})`;

      pill.addEventListener('click', () => {
        this.sound.playUIClick();
        this.selectedJournalChapter = ch;
        this.renderJournal();
      });
      this.elJournalChapterPills.appendChild(pill);
    }

    // 4. Active Chapter Showcase Card
    const chapter = StoryManager.getChapter(this.selectedJournalChapter);
    const progress = StoryManager.getChapterProgress(this.selectedJournalChapter, completedSet);
    const { start } = StoryManager.getLevelRangeForChapter(this.selectedJournalChapter);

    const keepsakeStatusHtml = progress.isComplete
      ? `
        <div class="showcase-keepsake-row earned">
          <span style="font-size:1.3rem;">${escapeHtml(chapter.keepsake.icon)}</span>
          <div>
            <strong>${escapeHtml(chapter.keepsake.name)}</strong> — ${escapeHtml(chapter.keepsake.description)}
          </div>
        </div>
      `
      : `
        <div class="showcase-keepsake-row">
          <span style="font-size:1.2rem; opacity:0.65;">🔒</span>
          <div>
            <strong>Keepsake: ${escapeHtml(chapter.keepsake.name)}</strong> — Complete all ${progress.totalSteps} levels of Chapter ${chapter.chapterNumber} to claim.
          </div>
        </div>
      `;

    this.elJournalShowcase.innerHTML = `
      ${this.buildPostcardHtml(chapter, progress.completedSteps, null, true)}
      <div class="showcase-volume">${escapeHtml(chapter.volumeTitle)}</div>
      <div class="showcase-location">${escapeHtml(chapter.location)} • Levels ${start}–${start + StoryManager.CHAPTER_SIZE - 1}</div>
      <p class="showcase-summary">${escapeHtml(chapter.summary)}</p>
      ${keepsakeStatusHtml}
    `;

    // 4. Entries List
    const highestCompletedInCh = progress.completedSteps.size > 0
      ? Math.max(...progress.completedSteps)
      : 0;

    this.elJournalEntries.innerHTML = chapter.entries
      .map((item) => {
        const levelNum = start + item.step - 1;
        const unlocked = progress.completedSteps.has(item.step);
        if (!unlocked) {
          return `
            <div class="journal-entry-card locked">
              <span>🔒 Level ${levelNum}</span>
              <span>Solve to reveal</span>
            </div>
          `;
        }
        const showTeaser = item.step === highestCompletedInCh;
        return `
          <div class="journal-entry-card">
            <div class="journal-entry-head">
              <span class="journal-entry-lvl">Level ${levelNum}</span>
              <span class="journal-entry-elixir">🧪 ${escapeHtml(item.elixir)}</span>
            </div>
            <p class="journal-entry-body">${escapeHtml(item.entry)}</p>
            ${showTeaser ? `<div class="journal-entry-teaser">✨ ${escapeHtml(item.nextTeaser)}</div>` : ''}
          </div>
        `;
      })
      .join('');
  }

  openSettings() {
    if (!this.modalSettings) return;
    if (this.elSettingAudio) {
      this.elSettingAudio.checked = !this.sound.isMuted;
    }
    if (this.elSettingSyncBg) {
      this.elSettingSyncBg.checked = Boolean(this.state.syncStoryBackground);
    }
    if (this.elResetConfirmBox) {
      this.elResetConfirmBox.hidden = true;
    }
    if (this.elSettingsSummary) {
      const completedSet = this.state.getCompletedLevelsSet();
      const activeCh = StoryManager.getChapterNumberForLevel(this.state.currentLevel);
      const highestCh = Math.max(
        activeCh,
        StoryManager.getChapterNumberForLevel(this.state.unlockedLevel)
      );
      const keepsakesCount = StoryManager.getCollectedKeepsakes(completedSet, highestCh).length;
      this.elSettingsSummary.innerHTML = `
        <div class="summary-tile">
          <div class="summary-value">Level ${this.state.currentLevel}</div>
          <div class="summary-label">Current Level</div>
        </div>
        <div class="summary-tile">
          <div class="summary-value">Chapter ${activeCh}</div>
          <div class="summary-label">Story Chapter</div>
        </div>
        <div class="summary-tile">
          <div class="summary-value">⭐ ${this.state.totalStars}</div>
          <div class="summary-label">Total Stars</div>
        </div>
        <div class="summary-tile">
          <div class="summary-value">🗝️ ${keepsakesCount}</div>
          <div class="summary-label">Keepsakes</div>
        </div>
      `;
    }
    this.openModal(this.modalSettings);
  }
}
