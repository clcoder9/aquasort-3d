// UI Controller for AquaSort 3D: HUD, Modals, Live SVG Shop Previews, Next-Level Preview, Combos & Challenges

import confetti from 'canvas-confetti';
import { LevelGenerator, PALETTES } from '../game/LevelGenerator.js';
import { StoryManager } from '../story/StoryManager.js';
import { i18n } from '../i18n/I18nManager.js';
import { FLAG_SVGS } from '../i18n/flags.js';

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
    this.lastVictoryPayload = null;
    this.giveUpHasCustomMessage = false;

    this.initElements();
    this.attachEventListeners();
    this.elBtnSound.textContent = this.sound.isMuted ? '🔇' : '🔊';
    this.applyLanguage();
    i18n.onChange(() => this.applyLanguage());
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

    // Language selector elements
    this.elLangSwitcher = document.getElementById('lang-switcher');
    this.elBtnLang = document.getElementById('btn-lang');
    this.elBtnLangFlag = document.getElementById('btn-lang-flag');
    this.elLangMenu = document.getElementById('lang-menu');
    this.elLangOptions = document.querySelectorAll('.lang-option');
    this.elLangSegBtns = document.querySelectorAll('.lang-seg-btn');

    document.querySelectorAll('[data-flag="en"]').forEach((el) => {
      el.innerHTML = FLAG_SVGS.en;
    });
    document.querySelectorAll('[data-flag="th"]').forEach((el) => {
      el.innerHTML = FLAG_SVGS.th;
    });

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

    if (this.elBtnLang && this.elLangMenu) {
      this.elBtnLang.addEventListener('click', (e) => {
        e.stopPropagation();
        this.sound.playUIClick();
        const willOpen = this.elLangMenu.hidden;
        this.setLangMenuOpen(willOpen);
        if (willOpen) {
          const activeOpt = this.elLangMenu.querySelector('.lang-option[aria-checked="true"]') || this.elLangMenu.querySelector('.lang-option');
          if (activeOpt) activeOpt.focus();
        }
      });

      document.addEventListener('pointerdown', (e) => {
        if (!this.elLangMenu.hidden && this.elLangSwitcher && !this.elLangSwitcher.contains(e.target)) {
          this.setLangMenuOpen(false);
        }
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !this.elLangMenu.hidden) {
          e.preventDefault();
          e.stopPropagation();
          this.setLangMenuOpen(false);
          this.elBtnLang.focus();
        }
      });
    }

    const handleLangPick = (code) => {
      if (!code) return;
      i18n.setLanguage(code, { persist: true });
      this.setLangMenuOpen(false);
      this.sound.playUIClick();
      this.haptic.tap();
      this.showToast(i18n.t('lang.switchedToast'), 1500);
    };

    this.elLangOptions.forEach((btn) => {
      btn.addEventListener('click', () => handleLangPick(btn.getAttribute('data-lang')));
    });

    this.elLangSegBtns.forEach((btn) => {
      btn.addEventListener('click', () => handleLangPick(btn.getAttribute('data-lang')));
    });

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

  setLangMenuOpen(isOpen) {
    if (!this.elLangMenu || !this.elBtnLang) return;
    this.elLangMenu.hidden = !isOpen;
    this.elBtnLang.setAttribute('aria-expanded', String(Boolean(isOpen)));
  }

  isLangMenuOpen() {
    return Boolean(this.elLangMenu && !this.elLangMenu.hidden);
  }

  syncLanguageControls() {
    const lang = i18n.getLanguage();
    if (this.elBtnLangFlag) {
      this.elBtnLangFlag.innerHTML = FLAG_SVGS[lang] || FLAG_SVGS.en;
    }
    this.elLangOptions.forEach((btn) => {
      btn.setAttribute('aria-checked', String(btn.getAttribute('data-lang') === lang));
    });
    this.elLangSegBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.getAttribute('data-lang') === lang));
    });
  }

  applyLanguage() {
    i18n.applyToDOM();
    this.syncLanguageControls();
    this.updateHUD();

    if (this.modalLevels && this.modalLevels.open) {
      this.renderLevelGrid();
    }
    if (this.modalShop && this.modalShop.open) {
      this.renderShop();
    }
    if (this.modalDaily && this.modalDaily.open) {
      this.renderDailyModal();
    }
    if (this.modalJournal && this.modalJournal.open) {
      this.renderJournal();
    }
    if (this.modalSettings && this.modalSettings.open) {
      this.renderSettingsSummary();
    }
    if (this.modalGiveUp && this.modalGiveUp.open && !this.giveUpHasCustomMessage && this.elGiveUpMessage) {
      this.elGiveUpMessage.textContent = i18n.t('giveup.defaultMsg');
    }
    if (this.modalVictory && this.modalVictory.open && this.lastVictoryPayload) {
      if (this.lastVictoryPayload.type === 'blitz') {
        this.renderBlitzSummaryContent(this.lastVictoryPayload.score, this.lastVictoryPayload.bestScore);
      } else {
        this.renderVictoryContent(this.lastVictoryPayload.starsEarned);
      }
    }
  }

  openModal(modal) {
    this.setLangMenuOpen(false);
    if (modal === this.modalGiveUp && this.elBtnGiveUpSkip) {
      this.elBtnGiveUpSkip.style.display = this.state.gameMode === 'campaign' ? '' : 'none';
    }
    if (modal && !modal.open) modal.showModal();
  }

  openGiveUpModal(customMessage) {
    this.giveUpHasCustomMessage = Boolean(customMessage);
    if (this.elGiveUpMessage) {
      this.elGiveUpMessage.textContent = customMessage || i18n.t('giveup.defaultMsg');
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
    let label = i18n.t('combo.combo', { count: comboCount });
    if (comboCount >= 5) label = i18n.t('combo.onFire', { count: comboCount });
    else if (comboCount >= 3) label = i18n.t('combo.flow', { count: comboCount });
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
      this.elLevelTitle.textContent = i18n.t('hud.blitzTitle', { score: this.state.blitzScore });
      this.elLevelSub.textContent = i18n.t('hud.blitzSub', { time: `${mm}:${ss}`, best: this.state.blitzBestScore });
      if (secs <= 15) this.elLevelSub.classList.add('blitz-urgent');
    } else if (this.state.gameMode === 'tall') {
      this.elLevelTitle.textContent = i18n.t('hud.tallTitle', { stage: this.state.challengeStage + 1 });
      this.elLevelSub.textContent = i18n.t('hud.tallSub', { moves: this.state.movesCount, par: this.state.parMoves, stars: starGauge });
    } else if (this.state.gameMode === 'locked') {
      this.elLevelTitle.textContent = i18n.t('hud.lockedTitle', { stage: this.state.challengeStage + 1 });
      const lockStatus = this.state.lockedBottles.size > 0 ? i18n.t('hud.lockedStatus') : i18n.t('hud.unlockedStatus');
      this.elLevelSub.textContent = i18n.t('hud.lockedSub', { status: lockStatus, moves: this.state.movesCount, par: this.state.parMoves, stars: starGauge });
    } else if (this.state.gameMode === 'colortarget') {
      this.elLevelTitle.textContent = i18n.t('hud.colorTargetTitle', { stage: this.state.challengeStage + 1 });
      this.elLevelSub.textContent = i18n.t('hud.movesSub', { moves: this.state.movesCount, par: this.state.parMoves, stars: starGauge });
    } else if (this.state.isDailyMode) {
      this.elLevelTitle.textContent = i18n.t('hud.dailyTitle');
      const tags = [];
      if (this.state.bottleCapacity === 5) tags.push('5L');
      if (this.state.lockedBottles.size > 0) tags.push('🔒');
      if (this.state.bottleColorTargets && this.state.bottleColorTargets.size > 0) tags.push('🎯');
      const prefix = tags.length > 0 ? `${tags.join(' ')} • ` : '';
      this.elLevelSub.textContent = `${prefix}${i18n.t('hud.movesSub', { moves: this.state.movesCount, par: this.state.parMoves, stars: starGauge })}`;
    } else {
      const tags = [];
      if (this.state.bottleCapacity === 5) tags.push('5L');
      if (this.state.lockedBottles.size > 0) tags.push('🔒');
      if (this.state.bottleColorTargets && this.state.bottleColorTargets.size > 0) tags.push('🎯');
      const prefix = tags.length > 0 ? `${tags.join(' ')} • ` : '';
      this.elLevelTitle.textContent = i18n.t('hud.levelTitle', { level: this.state.currentLevel });
      this.elLevelSub.textContent = `${prefix}${i18n.t('hud.movesSub', { moves: this.state.movesCount, par: this.state.parMoves, stars: starGauge })}`;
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
    this.elExtraBottleTag.textContent = i18n.t('hud.leftTag', { count: remainingBottles });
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
    const volLabel = chapter.volumeNumber
      ? i18n.t('journal.volChPill', { vol: toRoman(chapter.volumeNumber), ch: chapter.chapterNumber })
      : i18n.t('journal.chapterPill', { ch: chapter.chapterNumber });
    const titleLangAttr = (chapter.contentLang && chapter.contentLang !== i18n.getLanguage())
      ? ` lang="${escapeHtml(chapter.contentLang)}"`
      : '';
    return `
      <div class="story-postcard ${isLarge ? 'large' : ''}" style="background-image: url('${bgUrl}')">
        <div class="postcard-slices">${slices}</div>
        <div class="postcard-overlay">
          <div class="postcard-top-row">
            <span class="postcard-pill">${volLabel}</span>
            <span class="postcard-pill">${completedCount}/${StoryManager.CHAPTER_SIZE}</span>
          </div>
          <div class="postcard-title"${titleLangAttr}>${escapeHtml(chapter.title)}</div>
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
    const storyLangAttr = (chapter.contentLang && chapter.contentLang !== i18n.getLanguage())
      ? ` lang="${escapeHtml(chapter.contentLang)}"`
      : '';

    const keepsakeHtml = isChapterFinale
      ? `
        <div class="keepsake-earned-banner">
          <span class="keepsake-earned-icon">${escapeHtml(chapter.keepsake.icon)}</span>
          <div>
            <div class="keepsake-earned-title">${escapeHtml(i18n.t('journal.keepsakeEarned', { name: chapter.keepsake.name }))}</div>
            <div class="keepsake-earned-desc"${storyLangAttr}>${escapeHtml(chapter.keepsake.description)}</div>
          </div>
        </div>
      `
      : '';

    const teaserLabel = isChapterFinale && nextChapterPreview
      ? escapeHtml(i18n.t('journal.upNextChapter', { ch: nextChapterPreview.chapterNumber, title: nextChapterPreview.title }))
      : (nextLevelNum
        ? escapeHtml(i18n.t('journal.nextLevelTeaser', { level: nextLevelNum, teaser: entry.nextTeaser }))
        : escapeHtml(entry.nextTeaser));

    this.elVictoryStoryCard.innerHTML = `
      ${this.buildPostcardHtml(chapter, progress.completedSteps, step, false)}
      <div class="victory-story-content">
        <div class="story-elixir-row">
          <span class="story-elixir-badge"${storyLangAttr}>${escapeHtml(i18n.t('journal.brewed', { name: entry.elixir }))}</span>
          <button id="btn-victory-read-journal" type="button" class="story-link-btn">${escapeHtml(i18n.t('journal.readJournal'))}</button>
        </div>
        <p class="story-entry-text"${storyLangAttr}>${escapeHtml(entry.entry)}</p>
        ${keepsakeHtml}
        <div class="story-teaser-box"${storyLangAttr}>✨ ${teaserLabel}</div>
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
    const tags = [
      i18n.t('victory.colorsCount', { count: cfg.colorCount }),
      i18n.t('victory.bottlesCount', { count: cfg.totalBottles })
    ];
    const specialTags = [];
    if (cfg.capacity === 5) specialTags.push(i18n.t('victory.tagTall'));
    if (cfg.lockedCount > 0) specialTags.push(i18n.t('victory.tagLocked'));
    if (cfg.colorTargetCount > 0) specialTags.push(i18n.t('victory.tagColorTarget'));
    if (cfg.mysteryMax > 0) specialTags.push(i18n.t('victory.tagMystery'));

    this.elVictoryNextPreview.innerHTML = `
      <div class="next-preview-title">${escapeHtml(i18n.t('victory.upNext', { level: nextLvl }))}</div>
      <div class="next-preview-tags">
        ${tags.map((t) => `<span class="preview-tag">${escapeHtml(t)}</span>`).join('')}
        ${specialTags.map((t) => `<span class="preview-tag special">${escapeHtml(t)}</span>`).join('')}
      </div>
    `;
    this.elVictoryNextPreview.classList.add('visible');
  }

  renderVictoryContent(starsEarned) {
    if (this.elVictoryTitle) {
      this.elVictoryTitle.textContent = this.state.gameMode === 'campaign'
        ? i18n.t('victory.titleCampaign')
        : this.state.gameMode === 'tall'
          ? i18n.t('victory.titleTall')
          : this.state.gameMode === 'locked'
            ? i18n.t('victory.titleLocked')
            : this.state.gameMode === 'colortarget'
              ? i18n.t('victory.titleColorTarget')
              : i18n.t('victory.titleDaily');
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
      ? i18n.t(
        this.state.extraBottlesUsed > 1 ? 'victory.helperBottlePlural' : 'victory.helperBottleSingular',
        { count: this.state.extraBottlesUsed }
      )
      : '';
    const bonusNote = (this.state.isDailyMode && this.state.lastDailyBonusEarned)
      ? i18n.t('victory.dailyBonus')
      : '';
    this.elVictoryStats.textContent = i18n.t('victory.statsBase', {
      moves: this.state.movesCount,
      par: this.state.parMoves,
      penalty: penaltyNote,
      bonus: bonusNote
    });

    this.renderVictoryStoryCard();
    this.renderNextLevelPreview();

    if (this.elBtnNextLevel) {
      if (this.state.gameMode === 'daily') {
        this.elBtnNextLevel.textContent = i18n.t('victory.backToLevel', { level: this.state.currentLevel });
      } else if (this.state.gameMode === 'tall') {
        this.elBtnNextLevel.textContent = i18n.t('victory.nextTall');
      } else if (this.state.gameMode === 'locked') {
        this.elBtnNextLevel.textContent = i18n.t('victory.nextLocked');
      } else if (this.state.gameMode === 'colortarget') {
        this.elBtnNextLevel.textContent = i18n.t('victory.nextTarget');
      } else {
        this.elBtnNextLevel.textContent = i18n.t('victory.nextLevel');
      }
    }
    if (this.elBtnReplayLevel) {
      this.elBtnReplayLevel.textContent = i18n.t('victory.replay');
    }
  }

  showVictory(starsEarned) {
    this.lastVictoryPayload = { type: 'victory', starsEarned };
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

    this.renderVictoryContent(starsEarned);
    this.openModal(this.modalVictory);
    this.updateHUD();
  }

  renderBlitzSummaryContent(score, bestScore) {
    if (this.elVictoryTitle) this.elVictoryTitle.textContent = i18n.t('victory.titleBlitz');
    if (this.elVictoryBestBadge) this.elVictoryBestBadge.hidden = true;
    const stars = score >= 5 ? 3 : score >= 2 ? 2 : score >= 1 ? 1 : 0;
    let starsHtml = '';
    for (let i = 1; i <= 3; i++) {
      starsHtml += i <= stars
        ? `<span class="star-filled" style="animation-delay: ${(i - 1) * 0.12}s">⭐</span>`
        : `<span class="star-empty">★</span>`;
    }
    this.elVictoryStars.innerHTML = starsHtml;
    this.elVictoryStats.textContent = i18n.t(
      score === 1 ? 'victory.blitzStatsSingular' : 'victory.blitzStatsPlural',
      { score, best: bestScore }
    );
    if (this.elVictoryStoryCard) {
      this.elVictoryStoryCard.hidden = true;
      this.elVictoryStoryCard.innerHTML = '';
    }
    if (this.elVictoryNextPreview) this.elVictoryNextPreview.classList.remove('visible');
    if (this.elBtnNextLevel) this.elBtnNextLevel.textContent = i18n.t('victory.backToLevel', { level: this.state.currentLevel });
    if (this.elBtnReplayLevel) this.elBtnReplayLevel.textContent = i18n.t('victory.playBlitzAgain');
  }

  showBlitzSummary(score, bestScore) {
    this.lastVictoryPayload = { type: 'blitz', score, bestScore };
    const blitzStars = score >= 5 ? 3 : score >= 2 ? 2 : 1;
    this.sound.playVictory(blitzStars);
    this.haptic.victory();
    this.setQuickFinishVisible(false);
    this.setDeadlockState(false);
    this.renderBlitzSummaryContent(score, bestScore);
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
    this.elPaginationLabel.textContent = i18n.t('levels.rangeLabel', { start, end });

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
        ? `<span class="level-moves-mini">${escapeHtml(i18n.t('levels.movesMini', { n: bestMoves }))}</span>`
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
      { id: 'classic', req: 0 },
      { id: 'flask', req: 15 },
      { id: 'potion', req: 45 },
      { id: 'decanter', req: 90 },
      {
        id: 'chalice',
        req: 120,
        reqLabel: i18n.t('shop.skins.chalice.reqLabel'),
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
      const skinName = i18n.t(`shop.skins.${skin.id}.name`);
      const skinDesc = i18n.t(`shop.skins.${skin.id}.desc`);

      const card = document.createElement('button');
      card.type = 'button';
      card.disabled = !isUnlocked;
      card.setAttribute('aria-pressed', String(isSelected));
      card.className = `unlock-card ${isSelected ? 'selected' : ''} ${!isUnlocked ? 'locked' : ''}`;
      card.innerHTML = `
        <div class="shop-svg-preview">${SKIN_SVGS[skin.id] || ''}</div>
        <div class="unlock-title">${escapeHtml(skinName)}</div>
        <div class="unlock-desc">${escapeHtml(isUnlocked ? (isSelected ? i18n.t('shop.equipped') : skinDesc) : lockText)}</div>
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
      { id: 'vibrant', req: 0 },
      { id: 'apothecary', req: 25 },
      { id: 'pastel', req: 60 },
      {
        id: 'oceanic',
        req: 95,
        reqLabel: i18n.t('shop.themes.oceanic.reqLabel'),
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
      const themeName = i18n.t(`shop.themes.${th.id}.name`);
      const themeDesc = i18n.t(`shop.themes.${th.id}.desc`);
      const swatches = (PALETTES[th.id] || []).slice(0, 6)
        .map((c) => `<span class="theme-swatch" style="background:${c.hex}" title="${escapeHtml(i18n.colorName(c.name))}"></span>`)
        .join('');

      const card = document.createElement('button');
      card.type = 'button';
      card.disabled = !isUnlocked;
      card.setAttribute('aria-pressed', String(isSelected));
      card.className = `unlock-card ${isSelected ? 'selected' : ''} ${!isUnlocked ? 'locked' : ''}`;
      card.innerHTML = `
        <div class="theme-swatches">${swatches}</div>
        <div class="unlock-title">${escapeHtml(themeName)}</div>
        <div class="unlock-desc">${escapeHtml(isUnlocked ? (isSelected ? i18n.t('shop.equipped') : themeDesc) : lockText)}</div>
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

  renderDailyModal() {
    const today = new Date();
    const dateStr = today.toLocaleDateString(i18n.getLocale(), { month: 'short', day: 'numeric', year: 'numeric' });
    this.elDailyDate.textContent = dateStr;
    this.elDailyStreak.textContent = i18n.t(
      this.state.dailyStreak === 1 ? 'daily.streakSingular' : 'daily.streakPlural',
      { count: this.state.dailyStreak }
    );
    if (this.elDailyStreakPips) {
      const filled = Math.min(7, this.state.dailyStreak);
      this.elDailyStreakPips.innerHTML = Array.from({ length: 7 }, (_, i) =>
        `<span class="streak-pip ${i < filled ? 'filled' : ''}"></span>`
      ).join('');
    }
    if (this.elBlitzBest) {
      this.elBlitzBest.textContent = i18n.t('daily.blitzBest', { count: this.state.blitzBestScore });
    }
    const dateKey = this.state.getTodayDateKey
      ? this.state.getTodayDateKey()
      : `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
    const completedToday = this.state.isDailyCompletedToday
      ? this.state.isDailyCompletedToday(dateKey)
      : (this.state.lastDailyDate === dateKey);
    if (this.elBtnStartDaily) {
      this.elBtnStartDaily.textContent = completedToday
        ? i18n.t('daily.completedToday')
        : i18n.t('daily.playToday');
    }
  }

  openDailyModal() {
    this.renderDailyModal();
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
        `<div class="keepsake-empty">${escapeHtml(i18n.t('journal.keepsakeEmpty'))}</div>`;
    } else {
      this.elJournalKeepsakes.innerHTML = keepsakes
        .map(
          (k) => `
            <span class="keepsake-chip" title="${escapeHtml(i18n.t('journal.chPillProgress', { ch: k.chapterNumber, done: StoryManager.CHAPTER_SIZE, total: StoryManager.CHAPTER_SIZE }))}: ${escapeHtml(k.keepsake.description)}">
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
          ? i18n.t('journal.volPillComplete', { vol: toRoman(v) })
          : i18n.t('journal.volPillProgress', { vol: toRoman(v), done: doneInVol, total: StoryManager.VOLUME_SIZE });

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
        ? i18n.t('journal.chPillLocked', { ch })
        : progress.isComplete
          ? i18n.t('journal.chPillComplete', { ch })
          : i18n.t('journal.chPillProgress', { ch, done: progress.completedCount, total: progress.totalSteps });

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
    const storyLangAttr = (chapter.contentLang && chapter.contentLang !== i18n.getLanguage())
      ? ` lang="${escapeHtml(chapter.contentLang)}"`
      : '';

    const keepsakeStatusHtml = progress.isComplete
      ? `
        <div class="showcase-keepsake-row earned">
          <span style="font-size:1.3rem;">${escapeHtml(chapter.keepsake.icon)}</span>
          <div${storyLangAttr}>
            <strong>${escapeHtml(chapter.keepsake.name)}</strong> — ${escapeHtml(chapter.keepsake.description)}
          </div>
        </div>
      `
      : `
        <div class="showcase-keepsake-row">
          <span style="font-size:1.2rem; opacity:0.65;">🔒</span>
          <div>
            <strong>${escapeHtml(i18n.t('journal.keepsakeLocked', { name: chapter.keepsake.name }))}</strong> — ${escapeHtml(i18n.t('journal.keepsakeLockedDesc', { total: progress.totalSteps, ch: chapter.chapterNumber }))}
          </div>
        </div>
      `;

    this.elJournalShowcase.innerHTML = `
      ${this.buildPostcardHtml(chapter, progress.completedSteps, null, true)}
      <div class="showcase-volume">${escapeHtml(chapter.volumeTitle)}</div>
      <div class="showcase-location"${storyLangAttr}>${escapeHtml(i18n.t('journal.levelsRange', { location: chapter.location, start, end: start + StoryManager.CHAPTER_SIZE - 1 }))}</div>
      <p class="showcase-summary"${storyLangAttr}>${escapeHtml(chapter.summary)}</p>
      ${keepsakeStatusHtml}
    `;

    // 5. Entries List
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
              <span>${escapeHtml(i18n.t('journal.lockedLevel', { level: levelNum }))}</span>
              <span>${escapeHtml(i18n.t('journal.solveToReveal'))}</span>
            </div>
          `;
        }
        const showTeaser = item.step === highestCompletedInCh;
        return `
          <div class="journal-entry-card">
            <div class="journal-entry-head">
              <span class="journal-entry-lvl">${escapeHtml(i18n.t('journal.levelLabel', { level: levelNum }))}</span>
              <span class="journal-entry-elixir"${storyLangAttr}>🧪 ${escapeHtml(item.elixir)}</span>
            </div>
            <p class="journal-entry-body"${storyLangAttr}>${escapeHtml(item.entry)}</p>
            ${showTeaser ? `<div class="journal-entry-teaser"${storyLangAttr}>✨ ${escapeHtml(item.nextTeaser)}</div>` : ''}
          </div>
        `;
      })
      .join('');
  }

  renderSettingsSummary() {
    if (!this.elSettingsSummary) return;
    const completedSet = this.state.getCompletedLevelsSet();
    const activeCh = StoryManager.getChapterNumberForLevel(this.state.currentLevel);
    const highestCh = Math.max(
      activeCh,
      StoryManager.getChapterNumberForLevel(this.state.unlockedLevel)
    );
    const keepsakesCount = StoryManager.getCollectedKeepsakes(completedSet, highestCh).length;
    this.elSettingsSummary.innerHTML = `
      <div class="summary-tile">
        <div class="summary-value">${escapeHtml(i18n.t('journal.levelLabel', { level: this.state.currentLevel }))}</div>
        <div class="summary-label">${escapeHtml(i18n.t('settings.currentLevel'))}</div>
      </div>
      <div class="summary-tile">
        <div class="summary-value">${escapeHtml(i18n.t('journal.chapterPill', { ch: activeCh }))}</div>
        <div class="summary-label">${escapeHtml(i18n.t('settings.storyChapter'))}</div>
      </div>
      <div class="summary-tile">
        <div class="summary-value">⭐ ${this.state.totalStars}</div>
        <div class="summary-label">${escapeHtml(i18n.t('settings.totalStars'))}</div>
      </div>
      <div class="summary-tile">
        <div class="summary-value">🗝️ ${keepsakesCount}</div>
        <div class="summary-label">${escapeHtml(i18n.t('settings.keepsakes'))}</div>
      </div>
    `;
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
    this.syncLanguageControls();
    this.renderSettingsSummary();
    this.openModal(this.modalSettings);
  }
}
