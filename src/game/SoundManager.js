// Web Audio API Procedural Sound Synthesizer
// Completely offline, responsive, dynamic pitch modulation

class SoundManager {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.isMuted = false;
    this.activePourNodes = null;

    try {
      this.isMuted = localStorage.getItem('aquasort_muted') === '1';
    } catch (e) {
      this.isMuted = false;
    }
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  toggleSound() {
    this.isMuted = !this.isMuted;
    if (this.isMuted) {
      this.stopPourSound();
    }
    try {
      localStorage.setItem('aquasort_muted', this.isMuted ? '1' : '0');
    } catch (e) {
      // Ignore storage failures
    }
    return !this.isMuted;
  }

  stopPourSound() {
    if (!this.activePourNodes) return;
    try {
      this.activePourNodes.noise.stop();
    } catch (e) {}
    try {
      this.activePourNodes.glugOsc.stop();
    } catch (e) {}
    this.activePourNodes = null;
  }

  // Soft glass clink when selecting or tapping a bottle
  playSelect() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.exponentialRampToValueAtTime(1760, t + 0.04);
    osc.frequency.exponentialRampToValueAtTime(1320, t + 0.15);

    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 0.22);
  }

  // Realistic liquid trickle / glug when pouring
  startPourSound(duration = 0.8) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    this.stopPourSound();
    const safeDuration = Math.max(0.25, duration);
    const t = this.ctx.currentTime;

    // Filtered noise for water splash covering the full pour duration
    const bufferSize = Math.ceil(this.ctx.sampleRate * safeDuration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.3;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const bandpass = this.ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(450, t);
    bandpass.frequency.linearRampToValueAtTime(950, t + safeDuration);
    bandpass.Q.setValueAtTime(4.0, t);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.12, t);
    noiseGain.gain.linearRampToValueAtTime(0.16, t + safeDuration * 0.7);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + safeDuration);

    noise.connect(bandpass);
    bandpass.connect(noiseGain);
    noiseGain.connect(this.ctx.destination);

    // Resonant water bubble glug
    const glugOsc = this.ctx.createOscillator();
    const glugGain = this.ctx.createGain();
    glugOsc.type = 'sine';
    glugOsc.frequency.setValueAtTime(260, t);
    glugOsc.frequency.exponentialRampToValueAtTime(520, t + safeDuration * 0.5);
    glugOsc.frequency.exponentialRampToValueAtTime(380, t + safeDuration);

    glugGain.gain.setValueAtTime(0.14, t);
    glugGain.gain.exponentialRampToValueAtTime(0.001, t + safeDuration);

    glugOsc.connect(glugGain);
    glugGain.connect(this.ctx.destination);

    this.activePourNodes = { noise, glugOsc };
    noise.onended = () => {
      if (this.activePourNodes && this.activePourNodes.noise === noise) {
        this.activePourNodes = null;
      }
    };

    noise.start(t);
    glugOsc.start(t);
    noise.stop(t + safeDuration);
    glugOsc.stop(t + safeDuration);
  }

  // Shimmering chime when a mystery layer reveals its true color
  playReveal() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const notes = [587.33, 739.99, 880.0, 1174.66, 1479.98]; // D major pentatonic shimmer
    notes.forEach((freq, idx) => {
      const t = this.ctx.currentTime + idx * 0.06;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  // Soft hollow cork pop when sealing a completed bottle
  playCorkPop() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.055);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.09);

    gain.gain.setValueAtTime(0.24, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  // Sparkling unlock chime when a locked bottle opens
  playUnlock() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const notes = [659.25, 880, 1174.66, 1567.98];
    notes.forEach((freq, idx) => {
      const t = this.ctx.currentTime + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  // Subtle ascending chime for consecutive smart pours
  playComboChime(combo = 2) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const scale = Math.pow(2, Math.min(combo - 1, 10) / 12);
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25 * scale, t);
    osc.frequency.exponentialRampToValueAtTime(659.25 * scale, t + 0.09);
    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  // Triumphant orchestral chime on completing a bottle (pitch rises with combo)
  playBottleComplete(combo = 0) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const pitch = Math.pow(2, Math.min(combo, 8) / 12);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const t = this.ctx.currentTime + idx * 0.08;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * pitch, t);

      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(t);
      osc.stop(t + 0.55);
    });
  }

  playVictory() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const chords = [
      { t: 0.0, notes: [440, 554.37, 659.25] },     // A
      { t: 0.2, notes: [493.88, 622.25, 739.99] },   // B
      { t: 0.45, notes: [554.37, 659.25, 880, 1108.73] } // C# major celebration
    ];

    chords.forEach(chord => {
      chord.notes.forEach(freq => {
        const t = this.ctx.currentTime + chord.t;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.15, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.8);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(t);
        osc.stop(t + 0.85);
      });
    });
  }

  playUndo() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(600, t);
    osc.frequency.exponentialRampToValueAtTime(300, t + 0.15);

    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 0.2);
  }

  playError() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(120, t + 0.14);

    gain.gain.setValueAtTime(0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 0.18);
  }
}

export const soundManager = new SoundManager();
