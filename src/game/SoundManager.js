// AAA Procedural Web Audio Engine for AquaSort 3D
// Studio DSP mastering bus, true stereo algorithmic conservatory reverb,
// physical modal glass synthesis, Minnaert bubble pouring acoustics, and orchestral celesta chimes.

const D_MAJOR_PENTATONIC = [
  587.33,  // D5
  659.25,  // E5
  739.99,  // F#5
  880.00,  // A5
  987.77,  // B5
  1174.66, // D6
  1318.51, // E6
  1479.98, // F#6
  1760.00  // A6
];

const COMBO_SEMITONE_STEPS = [0, 2, 4, 7, 9, 12];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function humanize(val, amount = 0.016) {
  return val * (1 + (Math.random() * 2 - 1) * amount);
}

class SoundManager {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.isMuted = false;
    this.activePour = null;

    // Master DSP bus nodes
    this.dryBus = null;
    this.reverbSend = null;
    this.convolver = null;
    this.reverbReturn = null;
    this.masterGain = null;
    this.compressor = null;

    // Pre-computed stereo noise buffers
    this.whiteNoiseBuffer = null;
    this.pinkNoiseBuffer = null;

    try {
      this.isMuted = localStorage.getItem('aquasort_muted') === '1';
    } catch (e) {
      this.isMuted = false;
    }
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this._buildMasterBus();
      this.whiteNoiseBuffer = this._createWhiteNoiseBuffer(2.5);
      this.pinkNoiseBuffer = this._createPinkNoiseBuffer(2.5);
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        const res = this.ctx.resume();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (e) {}
    }
  }

  _buildMasterBus() {
    const ctx = this.ctx;
    if (!ctx) return;

    this.dryBus = ctx.createGain();
    this.dryBus.gain.value = 1.0;

    // Reverb send with gentle low-cut so lows stay pristine and tight
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 1.0;

    const reverbHPF = ctx.createBiquadFilter();
    reverbHPF.type = 'highpass';
    reverbHPF.frequency.value = 165;
    reverbHPF.Q.value = 0.7;

    this.convolver = ctx.createConvolver();
    this.convolver.buffer = this._createConservatoryIR(1.55);

    this.reverbReturn = ctx.createGain();
    this.reverbReturn.gain.value = 0.72;

    // Master EQ & Glue Dynamics
    const masterMix = ctx.createGain();
    masterMix.gain.value = 1.0;

    const subCut = ctx.createBiquadFilter();
    subCut.type = 'highpass';
    subCut.frequency.value = 30;
    subCut.Q.value = 0.7;

    const airShelf = ctx.createBiquadFilter();
    airShelf.type = 'highshelf';
    airShelf.frequency.value = 7200;
    airShelf.gain.value = 1.5;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -10;
    this.compressor.knee.value = 16;
    this.compressor.ratio.value = 3.5;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.14;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.92;

    // Wiring: dry + wet -> EQ -> glue compressor -> master gain -> speakers
    this.dryBus.connect(masterMix);

    this.reverbSend.connect(reverbHPF);
    reverbHPF.connect(this.convolver);
    this.convolver.connect(this.reverbReturn);
    this.reverbReturn.connect(masterMix);

    masterMix.connect(subCut);
    subCut.connect(airShelf);
    airShelf.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);
  }

  // Synthesize a warm, sunlit glass-conservatory stereo Impulse Response
  // with distinct early reflections and progressively damped diffuse tail
  _createConservatoryIR(durationSec = 1.55) {
    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const length = Math.ceil(sr * durationSec);
    const ir = ctx.createBuffer(2, length, sr);

    const preDelaySamples = Math.floor(0.012 * sr);

    // Sculpted early reflections (time in sec, L gain, R gain)
    const earlyTaps = [
      [0.015, 0.34, 0.20],
      [0.023, 0.18, 0.31],
      [0.032, 0.26, 0.17],
      [0.044, 0.15, 0.24],
      [0.056, 0.19, 0.14],
      [0.068, 0.11, 0.16]
    ];

    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);

      // Early reflection taps with subtle 3-sample smoothing so they feel warm
      for (const [tapSec, gainL, gainR] of earlyTaps) {
        const idx = Math.floor(tapSec * sr);
        const g = (ch === 0 ? gainL : gainR) * 0.45;
        if (idx > 1 && idx < length - 2) {
          data[idx - 1] += g * 0.25;
          data[idx] += g * 0.5;
          data[idx + 1] += g * 0.25;
        }
      }

      // Frequency-damped diffuse tail (highs decay faster than warm mids)
      let lp1 = 0;
      let lp2 = 0;
      const tailLen = length - preDelaySamples;

      for (let i = preDelaySamples; i < length; i++) {
        const t = (i - preDelaySamples) / sr;
        const progress = (i - preDelaySamples) / tailLen;

        // Smooth fade-in of diffuse tail over first 30ms
        const bloom = Math.min(1, t / 0.03);
        const env = bloom * (0.62 * Math.exp(-3.2 * t) + 0.38 * Math.exp(-7.2 * t));

        // Progressive darkening from airy bright to warm wooden/glass decay
        const alpha = 0.26 * (1 - progress * 0.72) + 0.04;
        const white = Math.random() * 2 - 1;
        lp1 += alpha * (white - lp1);
        lp2 += (alpha * 0.85) * (lp1 - lp2);

        data[i] += lp2 * env * 0.22;
      }
    }

    return ir;
  }

  _createWhiteNoiseBuffer(seconds = 2.5) {
    const ctx = this.ctx;
    const len = Math.ceil(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return buffer;
  }

  // Paul Kellet pink noise (-3dB/octave) — warm, organic foundation for water, air, & glass transients
  _createPinkNoiseBuffer(seconds = 2.5) {
    const ctx = this.ctx;
    const len = Math.ceil(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
    }
    return buffer;
  }

  // Ensure at least 12ms lead-in on a brand-new AudioContext so the DynamicsCompressor
  // lookahead buffer never attenuates the very first click of a session.
  _now() {
    return this.ctx ? Math.max(this.ctx.currentTime, 0.012) : 0;
  }

  // Route a voice node to dry bus + optional stereo panner + reverb send
  _connectVoice(sourceNode, { pan = 0, reverbSend = 0.22 } = {}) {
    const ctx = this.ctx;
    let outNode = sourceNode;

    if (typeof ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.005) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clamp(pan, -0.85, 0.85);
      sourceNode.connect(panner);
      outNode = panner;
    }

    outNode.connect(this.dryBus);

    if (reverbSend > 0.001 && this.reverbSend) {
      const wetGain = ctx.createGain();
      wetGain.gain.value = clamp(reverbSend, 0, 1.0);
      outNode.connect(wetGain);
      wetGain.connect(this.reverbSend);
    }

    return outNode;
  }

  // Click-free filtered pink-noise micro-impulse (for glass contact, felt hammer, cork puff, latch)
  _playNoiseBurst({
    time,
    duration = 0.025,
    attack = 0.002,
    gain = 0.08,
    filterType = 'bandpass',
    freqStart = 1800,
    freqEnd = null,
    q = 2.0,
    pan = 0,
    reverbSend = 0.15,
    useWhite = false
  }) {
    const ctx = this.ctx;
    const buffer = useWhite ? this.whiteNoiseBuffer : this.pinkNoiseBuffer;
    if (!buffer) return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const maxOffset = Math.max(0.01, buffer.duration - duration - 0.05);
    const offset = Math.random() * maxOffset;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), time);
    if (freqEnd && freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), time + duration);
    }
    filter.Q.setValueAtTime(q, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, gain), time + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    src.connect(filter);
    filter.connect(env);
    this._connectVoice(env, { pan, reverbSend });

    src.start(time, offset, duration + 0.02);
  }

  // Authentic crystal-glass modal voice: warm fundamental + musical harmonic + faint glass mode
  _playGlassModal({
    time,
    freq,
    gain = 0.16,
    duration = 0.22,
    attack = 0.003,
    brightness = 0.14,
    pan = 0,
    reverbSend = 0.22,
    glideFrom = null,
    glideTime = 0.02
  }) {
    const ctx = this.ctx;
    const voiceGain = ctx.createGain();
    voiceGain.gain.value = 1.0;
    this._connectVoice(voiceGain, { pan, reverbSend });

    const partials = [
      { ratio: 1.0, amp: 1.0, decay: duration, glide: true },
      { ratio: 1.498, amp: 0.24 * (0.6 + brightness), decay: duration * 0.65, glide: false },
      { ratio: 2.756, amp: brightness * 0.42, decay: Math.min(duration * 0.38, 0.085), glide: false }
    ];

    for (const p of partials) {
      if (p.amp < 0.003) continue;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';

      const targetF = freq * p.ratio;
      if (p.glide && glideFrom) {
        osc.frequency.setValueAtTime(glideFrom * p.ratio, time);
        osc.frequency.exponentialRampToValueAtTime(targetF, time + glideTime);
      } else {
        osc.frequency.setValueAtTime(targetF, time);
      }

      const peak = Math.max(0.0002, gain * p.amp);
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(peak, time + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, time + p.decay);

      osc.connect(env);
      env.connect(voiceGain);
      osc.start(time);
      osc.stop(time + p.decay + 0.025);
    }
  }

  // Boutique celesta / crystal-harp acoustic voice for chimes, reveals, and victory fanfares
  _playCelestaNote({
    time,
    freq,
    gain = 0.16,
    duration = 0.75,
    pan = 0,
    reverbSend = 0.4,
    sparkle = 0.22,
    detuneCents = 0
  }) {
    const ctx = this.ctx;
    const voiceBus = ctx.createGain();
    voiceBus.gain.value = 1.0;
    this._connectVoice(voiceBus, { pan, reverbSend });

    // Primary pure celesta fundamental (optionally stereo-chorused for lush warmth)
    const detunes = detuneCents > 0 ? [-detuneCents, detuneCents] : [0];
    const ampScale = detunes.length > 1 ? 0.58 : 1.0;

    for (const d of detunes) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, time);
      if (d !== 0) osc.detune.setValueAtTime(d, time);

      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(Math.max(0.0002, gain * ampScale), time + 0.005);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * ampScale * 0.35), time + duration * 0.28);
      env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      osc.connect(env);
      env.connect(voiceBus);
      osc.start(time);
      osc.stop(time + duration + 0.03);
    }

    // Warm second harmonic (gives acoustic chime richness)
    const h2 = ctx.createOscillator();
    const h2Env = ctx.createGain();
    h2.type = 'sine';
    h2.frequency.setValueAtTime(freq * 2.0, time);
    h2Env.gain.setValueAtTime(0.0001, time);
    h2Env.gain.linearRampToValueAtTime(Math.max(0.0002, gain * 0.22), time + 0.004);
    h2Env.gain.exponentialRampToValueAtTime(0.0001, time + duration * 0.45);
    h2.connect(h2Env);
    h2Env.connect(voiceBus);
    h2.start(time);
    h2.stop(time + duration * 0.45 + 0.03);

    // Delicate crystalline bell overtone (3x harmonic, short sparkle)
    if (sparkle > 0.01 && freq * 3 < 13000) {
      const h3 = ctx.createOscillator();
      const h3Env = ctx.createGain();
      h3.type = 'sine';
      h3.frequency.setValueAtTime(freq * 3.0, time);
      h3Env.gain.setValueAtTime(0.0001, time);
      h3Env.gain.linearRampToValueAtTime(Math.max(0.0002, gain * sparkle * 0.26), time + 0.003);
      h3Env.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.18, duration * 0.25));
      h3.connect(h3Env);
      h3Env.connect(voiceBus);
      h3.start(time);
      h3.stop(time + Math.min(0.18, duration * 0.25) + 0.025);
    }

    // Ultra-soft felt hammer transient
    this._playNoiseBurst({
      time,
      duration: 0.012,
      attack: 0.0015,
      gain: gain * 0.14,
      filterType: 'bandpass',
      freqStart: clamp(freq * 2.4, 900, 5200),
      q: 2.2,
      pan,
      reverbSend: reverbSend * 0.5
    });
  }

  // Lush warm cinematic pad voice (low-passed detuned triangle/sine pair)
  _playWarmPadVoice({
    time,
    freq,
    gain = 0.09,
    attack = 0.18,
    hold = 0.35,
    release = 1.2,
    pan = 0,
    cutoffStart = 420,
    cutoffPeak = 1500,
    reverbSend = 0.52
  }) {
    const ctx = this.ctx;
    const total = attack + hold + release;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffStart, time);
    filter.frequency.exponentialRampToValueAtTime(cutoffPeak, time + attack + hold * 0.4);
    filter.frequency.exponentialRampToValueAtTime(Math.max(220, cutoffStart * 0.85), time + total);
    filter.Q.value = 0.8;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, gain), time + attack);
    env.gain.setValueAtTime(Math.max(0.0002, gain * 0.92), time + attack + hold);
    env.gain.exponentialRampToValueAtTime(0.0001, time + total);

    filter.connect(env);
    this._connectVoice(env, { pan, reverbSend });

    const oscA = ctx.createOscillator();
    oscA.type = 'triangle';
    oscA.frequency.setValueAtTime(freq, time);
    oscA.detune.setValueAtTime(-4.5, time);

    const oscB = ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.setValueAtTime(freq, time);
    oscB.detune.setValueAtTime(4.5, time);

    oscA.connect(filter);
    oscB.connect(filter);

    oscA.start(time);
    oscB.start(time);
    oscA.stop(time + total + 0.04);
    oscB.stop(time + total + 0.04);
  }

  // Physically-modeled Minnaert water bubble chirp (upward pitch sweep as bubble rises)
  _playWaterBubble({
    time,
    startFreq,
    endFreq,
    duration = 0.036,
    gain = 0.065,
    pan = 0,
    reverbSend = 0.24,
    destination = null
  }) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';

    osc.frequency.setValueAtTime(Math.max(120, startFreq), time);
    osc.frequency.exponentialRampToValueAtTime(Math.max(140, endFreq), time + duration);

    const peakTime = time + duration * 0.26;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, gain), peakTime);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(env);
    if (destination) {
      env.connect(destination);
    } else {
      this._connectVoice(env, { pan, reverbSend });
    }

    osc.start(time);
    osc.stop(time + duration + 0.015);
    return osc;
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

  _disconnectPour(pour) {
    if (!pour) return;
    pour.stopped = true;
    for (const node of pour.nodes) {
      try { node.disconnect(); } catch (e) {}
    }
  }

  stopPourSound() {
    if (!this.activePour) return;
    const pour = this.activePour;
    this.activePour = null;
    pour.stopped = true;

    const ctx = this.ctx;
    if (ctx && pour.masterEnv) {
      const now = ctx.currentTime;
      try {
        pour.masterEnv.gain.cancelScheduledValues(now);
        const currentVal = Math.max(0.0002, pour.masterEnv.gain.value || 0.15);
        pour.masterEnv.gain.setValueAtTime(currentVal, now);
        pour.masterEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      } catch (e) {}

      for (const src of pour.sources) {
        try { src.stop(now + 0.055); } catch (e) {}
      }
      setTimeout(() => this._disconnectPour(pour), 90);
    } else {
      for (const src of pour.sources) {
        try { src.stop(); } catch (e) {}
      }
      this._disconnectPour(pour);
    }
  }

  // -------------------------------------------------------------------------
  // 1. BOTTLE SELECT — Velvety Crystal Glass Lift (Reinvented!)
  // Tactile, warm, non-fatiguing, pitch subtly adapts to liquid fill level
  // -------------------------------------------------------------------------
  playSelect(options = {}) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const { fillRatio = 0.5, pan = 0 } = options;
    const t = this._now();
    const fill = clamp(fillRatio, 0, 1);

    // Fuller glass resonates slightly lower and richer; empty glass rings lighter & airier
    const baseFreq = humanize(615 - fill * 145, 0.018);

    // Tactile fingertip-on-crystal contact micro-impulse
    this._playNoiseBurst({
      time: t,
      duration: 0.011,
      attack: 0.0015,
      gain: 0.068,
      filterType: 'bandpass',
      freqStart: 2150 - fill * 350,
      q: 2.6,
      pan,
      reverbSend: 0.14
    });

    // Pure, steady crystal-glass modal resonance (no synthetic pitch-chirp)
    this._playGlassModal({
      time: t + 0.001,
      freq: baseFreq,
      gain: 0.205,
      duration: 0.205,
      attack: 0.0025,
      brightness: 0.16 - fill * 0.03,
      pan,
      reverbSend: 0.24
    });

    // Subtle internal liquid micro-stir when lifting a non-empty flask
    if (fill > 0.05) {
      this._playNoiseBurst({
        time: t + 0.012,
        duration: 0.058,
        attack: 0.014,
        gain: 0.026 * (0.45 + fill * 0.55),
        filterType: 'bandpass',
        freqStart: 640,
        freqEnd: 1080,
        q: 2.8,
        pan,
        reverbSend: 0.18
      });
    }
  }

  // -------------------------------------------------------------------------
  // 2. BOTTLE DESELECT — Soft Glass Set-Down on Wooden Shelf
  // -------------------------------------------------------------------------
  playDeselect(options = {}) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const { fillRatio = 0.5, pan = 0 } = options;
    const t = this._now();
    const fill = clamp(fillRatio, 0, 1);

    // Warm muted shelf placement thump
    const thumpOsc = this.ctx.createOscillator();
    const thumpEnv = this.ctx.createGain();
    thumpOsc.type = 'sine';
    thumpOsc.frequency.setValueAtTime(humanize(195 - fill * 30, 0.02), t);
    thumpOsc.frequency.exponentialRampToValueAtTime(112, t + 0.052);
    thumpEnv.gain.setValueAtTime(0.0001, t);
    thumpEnv.gain.linearRampToValueAtTime(0.095, t + 0.004);
    thumpEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.062);
    thumpOsc.connect(thumpEnv);
    this._connectVoice(thumpEnv, { pan, reverbSend: 0.12 });
    thumpOsc.start(t);
    thumpOsc.stop(t + 0.075);

    // Short damped glass tap (lower and softer than select, pure steady resonance)
    const tapFreq = humanize(465 - fill * 90, 0.018);
    this._playGlassModal({
      time: t + 0.002,
      freq: tapFreq,
      gain: 0.085,
      duration: 0.095,
      attack: 0.003,
      brightness: 0.06,
      pan,
      reverbSend: 0.15
    });

    // Soft glass-on-wood touch transient
    this._playNoiseBurst({
      time: t,
      duration: 0.012,
      attack: 0.002,
      gain: 0.042,
      filterType: 'lowpass',
      freqStart: 980,
      q: 0.9,
      pan,
      reverbSend: 0.08
    });
  }

  // -------------------------------------------------------------------------
  // 3. UI CLICK — Crisp Modern Glass-Droplet Button Tick
  // -------------------------------------------------------------------------
  playUIClick() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const t = this._now();
    const freq = humanize(760, 0.02);

    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.86, t + 0.022);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.14, t + 0.0025);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);

    osc.connect(env);
    this._connectVoice(env, { pan: 0, reverbSend: 0.12 });
    osc.start(t);
    osc.stop(t + 0.068);

    this._playNoiseBurst({
      time: t,
      duration: 0.008,
      attack: 0.001,
      gain: 0.036,
      filterType: 'bandpass',
      freqStart: 2500,
      q: 2.2,
      pan: 0,
      reverbSend: 0.08
    });
  }

  // -------------------------------------------------------------------------
  // 4. LIQUID POURING — AAA Physical Pour with Rising Cavity Resonance
  //    & Stochastic Minnaert Bubble Engine (Preserves beloved watery feel!)
  // -------------------------------------------------------------------------
  startPourSound(duration = 0.8, options = {}) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    this.stopPourSound();

    const ctx = this.ctx;
    const safeDuration = Math.max(0.28, duration);
    const {
      toFill = 0.25,
      toEndFill = clamp(toFill + 0.35, 0.2, 1.0),
      pan = 0
    } = options;

    const t = this._now();
    const sources = [];
    const nodes = [];

    // Master envelope for the entire pour (silky fade-in & fade-out, clean interruption)
    const masterEnv = ctx.createGain();
    masterEnv.gain.setValueAtTime(0.0001, t);
    masterEnv.gain.linearRampToValueAtTime(1.0, t + 0.038);
    masterEnv.gain.setValueAtTime(1.0, Math.max(t + 0.04, t + safeDuration - 0.075));
    masterEnv.gain.exponentialRampToValueAtTime(0.0001, t + safeDuration + 0.02);

    const outNode = this._connectVoice(masterEnv, { pan, reverbSend: 0.28 });
    nodes.push(masterEnv, outNode);

    // --- Layer A: Primary Liquid Stream (Helmholtz Cavity Pitch Rise) ---
    const streamNoise = ctx.createBufferSource();
    streamNoise.buffer = this.pinkNoiseBuffer;
    streamNoise.loop = true;

    const cavityFilter = ctx.createBiquadFilter();
    cavityFilter.type = 'bandpass';
    const fStart = 390 + clamp(toFill, 0, 1) * 320;
    const fEnd = Math.max(fStart + 140, 560 + clamp(toEndFill, 0, 1) * 520);
    cavityFilter.frequency.setValueAtTime(fStart, t);
    cavityFilter.frequency.exponentialRampToValueAtTime(fEnd, t + safeDuration);
    cavityFilter.Q.setValueAtTime(3.6, t);

    // Subtle organic turbulence LFO modulating the cavity resonance
    const turbLFO = ctx.createOscillator();
    const turbDepth = ctx.createGain();
    turbLFO.type = 'sine';
    turbLFO.frequency.setValueAtTime(6.2 + Math.random() * 1.4, t);
    turbDepth.gain.setValueAtTime(42, t);
    turbLFO.connect(turbDepth);
    turbDepth.connect(cavityFilter.frequency);

    const streamGain = ctx.createGain();
    streamGain.gain.setValueAtTime(0.24, t);
    streamGain.gain.linearRampToValueAtTime(0.32, t + safeDuration * 0.65);
    streamGain.gain.linearRampToValueAtTime(0.22, t + safeDuration);

    streamNoise.connect(cavityFilter);
    cavityFilter.connect(streamGain);
    streamGain.connect(masterEnv);

    // --- Layer B: High-Definition Surface Aeration / Crisp Liquid Sparkle ---
    const fizzFilter = ctx.createBiquadFilter();
    fizzFilter.type = 'bandpass';
    fizzFilter.frequency.setValueAtTime(2100 + clamp(toFill, 0, 1) * 450, t);
    fizzFilter.frequency.exponentialRampToValueAtTime(3100 + clamp(toEndFill, 0, 1) * 700, t + safeDuration);
    fizzFilter.Q.setValueAtTime(1.5, t);

    const fizzGain = ctx.createGain();
    fizzGain.gain.setValueAtTime(0.062, t);
    fizzGain.gain.linearRampToValueAtTime(0.085, t + safeDuration * 0.6);
    fizzGain.gain.linearRampToValueAtTime(0.04, t + safeDuration);

    streamNoise.connect(fizzFilter);
    fizzFilter.connect(fizzGain);
    fizzGain.connect(masterEnv);

    // --- Layer C: Warm Resonant Liquid Glug Body (Honors original warm pour character) ---
    const glugOsc = ctx.createOscillator();
    const glugGain = ctx.createGain();
    glugOsc.type = 'sine';
    const gStart = 245 + clamp(toFill, 0, 1) * 95;
    const gMid = 370 + clamp(toEndFill, 0, 1) * 145;
    const gEnd = 330 + clamp(toEndFill, 0, 1) * 185;
    glugOsc.frequency.setValueAtTime(gStart, t);
    glugOsc.frequency.exponentialRampToValueAtTime(gMid, t + safeDuration * 0.52);
    glugOsc.frequency.exponentialRampToValueAtTime(gEnd, t + safeDuration);

    // Gentle rhythmic liquid pulse (stays strictly positive, faded out cleanly by masterEnv)
    const glugLFO = ctx.createOscillator();
    const glugLFOGain = ctx.createGain();
    glugLFO.type = 'sine';
    glugLFO.frequency.setValueAtTime(7.8, t);
    glugLFOGain.gain.setValueAtTime(0.024, t);

    glugGain.gain.setValueAtTime(0.085, t);
    glugGain.gain.linearRampToValueAtTime(0.095, t + safeDuration * 0.55);
    glugGain.gain.linearRampToValueAtTime(0.052, t + safeDuration);

    glugLFO.connect(glugLFOGain);
    glugLFOGain.connect(glugGain.gain);
    glugOsc.connect(glugGain);
    glugGain.connect(masterEnv);

    sources.push(streamNoise, turbLFO, glugOsc, glugLFO);
    nodes.push(
      streamNoise, cavityFilter, turbLFO, turbDepth, streamGain,
      fizzFilter, fizzGain, glugOsc, glugGain, glugLFO, glugLFOGain
    );

    // --- Layer D: Stochastic Minnaert Water Bubbles / Droplets ---
    const bubbleBus = ctx.createGain();
    bubbleBus.gain.value = 1.0;
    bubbleBus.connect(masterEnv);
    nodes.push(bubbleBus);

    let cursor = 0.025;
    const endWindow = Math.max(0.12, safeDuration - 0.065);
    while (cursor < endWindow) {
      const progress = clamp(cursor / safeDuration, 0, 1);
      const localFill = toFill + (toEndFill - toFill) * progress;
      const baseBubbleFreq = (320 + localFill * 460) * (0.78 + Math.random() * 0.52);
      const bubbleDur = 0.024 + Math.random() * 0.024;
      const sweepRatio = 1.38 + Math.random() * 0.36;
      const bubbleAmp = (0.042 + Math.random() * 0.048) * (0.8 + 0.3 * Math.sin(progress * Math.PI));

      const bOsc = this._playWaterBubble({
        time: t + cursor,
        startFreq: baseBubbleFreq,
        endFreq: baseBubbleFreq * sweepRatio,
        duration: bubbleDur,
        gain: bubbleAmp,
        destination: bubbleBus
      });
      sources.push(bOsc);

      // Organic spacing between bubbles (slightly denser mid-pour)
      cursor += 0.034 + Math.random() * 0.044;
    }

    // --- Layer E: Crisp Final Settle Droplet as stream closes ---
    const settleFreq = 580 + clamp(toEndFill, 0, 1) * 420;
    const settleOsc = this._playWaterBubble({
      time: t + Math.max(0.08, safeDuration - 0.055),
      startFreq: settleFreq * 0.82,
      endFreq: settleFreq * 1.48,
      duration: 0.042,
      gain: 0.072,
      destination: bubbleBus
    });
    sources.push(settleOsc);

    const pour = { masterEnv, sources, nodes, stopped: false };
    this.activePour = pour;

    streamNoise.onended = () => {
      if (this.activePour === pour) {
        this.activePour = null;
      }
      this._disconnectPour(pour);
    };

    const startOffset = Math.random() * 0.8;
    streamNoise.start(t, startOffset);
    turbLFO.start(t);
    glugOsc.start(t);
    glugLFO.start(t);

    const stopAt = t + safeDuration + 0.03;
    streamNoise.stop(stopAt);
    turbLFO.stop(stopAt);
    glugOsc.stop(stopAt);
    glugLFO.stop(stopAt);
  }

  // -------------------------------------------------------------------------
  // 5. CORK POP — ASMR Studio Glass Bottle Cork Seal
  // -------------------------------------------------------------------------
  playCorkPop(options = {}) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const { pan = 0 } = options;
    const ctx = this.ctx;
    const t = this._now();

    // 1) Brief cork-in-glass suction squeak / pre-compression
    const preOsc = ctx.createOscillator();
    const preEnv = ctx.createGain();
    preOsc.type = 'sine';
    preOsc.frequency.setValueAtTime(285, t);
    preOsc.frequency.exponentialRampToValueAtTime(510, t + 0.017);
    preEnv.gain.setValueAtTime(0.0001, t);
    preEnv.gain.linearRampToValueAtTime(0.065, t + 0.005);
    preEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);
    preOsc.connect(preEnv);
    this._connectVoice(preEnv, { pan, reverbSend: 0.14 });
    preOsc.start(t);
    preOsc.stop(t + 0.024);

    // 2) Hollow bottle-neck "THWOP!" resonance
    const popT = t + 0.014;
    const popOsc = ctx.createOscillator();
    const popEnv = ctx.createGain();
    popOsc.type = 'sine';
    popOsc.frequency.setValueAtTime(165, popT);
    popOsc.frequency.exponentialRampToValueAtTime(humanize(520, 0.02), popT + 0.032);
    popOsc.frequency.exponentialRampToValueAtTime(245, popT + 0.075);

    popEnv.gain.setValueAtTime(0.0001, popT);
    popEnv.gain.linearRampToValueAtTime(0.28, popT + 0.004);
    popEnv.gain.exponentialRampToValueAtTime(0.0001, popT + 0.092);

    popOsc.connect(popEnv);
    this._connectVoice(popEnv, { pan, reverbSend: 0.26 });
    popOsc.start(popT);
    popOsc.stop(popT + 0.105);

    // 3) Punchy sub-body thump for tactile physicality
    const subOsc = ctx.createOscillator();
    const subEnv = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(125, popT);
    subOsc.frequency.exponentialRampToValueAtTime(58, popT + 0.048);
    subEnv.gain.setValueAtTime(0.0001, popT);
    subEnv.gain.linearRampToValueAtTime(0.18, popT + 0.003);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, popT + 0.055);
    subOsc.connect(subEnv);
    this._connectVoice(subEnv, { pan, reverbSend: 0.08 });
    subOsc.start(popT);
    subOsc.stop(popT + 0.065);

    // 4) Pressurized air-release puff
    this._playNoiseBurst({
      time: popT + 0.002,
      duration: 0.034,
      attack: 0.002,
      gain: 0.15,
      filterType: 'bandpass',
      freqStart: 1750,
      freqEnd: 950,
      q: 1.4,
      pan,
      reverbSend: 0.22
    });

    // 5) Subtle crystalline bottle ring (tuned to D6 so it harmonizes with bottle complete!)
    this._playGlassModal({
      time: popT + 0.006,
      freq: 1174.66,
      gain: 0.042,
      duration: 0.22,
      attack: 0.004,
      brightness: 0.18,
      pan,
      reverbSend: 0.35
    });
  }

  // -------------------------------------------------------------------------
  // 6. BOTTLE COMPLETE — Radiant Crystal Celesta Bloom (in D Major)
  //    Harmonically bridges smoothly into playVictory() on final bottle!
  // -------------------------------------------------------------------------
  playBottleComplete(combo = 0, options = {}) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const { pan = 0 } = options;
    const t = this._now() + 0.048; // Leaves crisp space for cork pop!

    // Musical pentatonic pitch escalation instead of harsh chromatic jumps
    const stepIdx = clamp(Math.max(0, combo - 1), 0, COMBO_SEMITONE_STEPS.length - 1);
    const pitchMult = Math.pow(2, COMBO_SEMITONE_STEPS[stepIdx] / 12);

    // Lush Dmaj9 crystal arpeggio (D5, F#5, A5, D6, E6)
    const chordNotes = [587.33, 739.99, 880.00, 1174.66, 1318.51];
    chordNotes.forEach((freq, idx) => {
      const noteTime = t + idx * 0.056;
      const spreadPan = clamp(pan + (idx - 2) * 0.14, -0.7, 0.7);
      const isTop = idx >= 3;
      this._playCelestaNote({
        time: noteTime,
        freq: freq * pitchMult,
        gain: isTop ? 0.145 : 0.135,
        duration: 0.68 + idx * 0.09,
        pan: spreadPan,
        reverbSend: 0.42,
        sparkle: isTop ? 0.32 : 0.2,
        detuneCents: isTop ? 2.5 : 0
      });
    });

    // Warm subtle tonic shimmer pad underneath
    this._playWarmPadVoice({
      time: t + 0.02,
      freq: 293.66 * pitchMult, // D4
      gain: 0.055,
      attack: 0.08,
      hold: 0.12,
      release: 0.62,
      pan: pan * 0.5,
      cutoffStart: 500,
      cutoffPeak: 1100,
      reverbSend: 0.45
    });
  }

  // -------------------------------------------------------------------------
  // 7. LEVEL COMPLETE / VICTORY — AAA Cinematic Orchestral-Crystal Fanfare!
  //    Lush Gmaj9 -> Aadd9 -> Dmaj9 resolution with harp cascade, warm velvet
  //    pad bloom, sunlit air shimmer, and stereo stardust chimes.
  // -------------------------------------------------------------------------
  playVictory(stars = 3) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const t = this._now();
    const starTier = clamp(Number.isFinite(stars) ? stars : 3, 1, 3);

    // --- 0.00s: Sunlit Conservatory Air Shimmer Swell ---
    this._playNoiseBurst({
      time: t,
      duration: 0.62,
      attack: 0.22,
      gain: 0.048,
      filterType: 'bandpass',
      freqStart: 680,
      freqEnd: 3400,
      q: 1.3,
      pan: 0,
      reverbSend: 0.58
    });

    // --- Phrase 1 (0.00s): Warm IV Pickup (Gmaj9) ---
    this._playWarmPadVoice({
      time: t,
      freq: 196.00, // G3
      gain: 0.075,
      attack: 0.08,
      hold: 0.22,
      release: 0.55,
      pan: -0.25,
      cutoffStart: 380,
      cutoffPeak: 1050,
      reverbSend: 0.5
    });

    const pickupHarp = [
      { freq: 392.00, dt: 0.00, pan: -0.42 }, // G4
      { freq: 493.88, dt: 0.05, pan: -0.28 }, // B4
      { freq: 587.33, dt: 0.10, pan: -0.14 }, // D5
      { freq: 739.99, dt: 0.15, pan: 0.00 },  // F#5
      { freq: 880.00, dt: 0.20, pan: 0.14 }   // A5
    ];

    for (const n of pickupHarp) {
      this._playCelestaNote({
        time: t + n.dt,
        freq: n.freq,
        gain: 0.135,
        duration: 0.65,
        pan: n.pan,
        reverbSend: 0.44,
        sparkle: 0.24
      });
    }

    // --- Phrase 2 (0.30s): Radiant V Lift (Aadd9) ---
    this._playWarmPadVoice({
      time: t + 0.29,
      freq: 220.00, // A3
      gain: 0.08,
      attack: 0.07,
      hold: 0.20,
      release: 0.52,
      pan: 0.22,
      cutoffStart: 420,
      cutoffPeak: 1200,
      reverbSend: 0.5
    });

    const liftHarp = [
      { freq: 440.00, dt: 0.30, pan: -0.18 }, // A4
      { freq: 554.37, dt: 0.35, pan: 0.00 },  // C#5
      { freq: 659.25, dt: 0.40, pan: 0.18 },  // E5
      { freq: 987.77, dt: 0.46, pan: 0.34 }   // B5
    ];

    for (const n of liftHarp) {
      this._playCelestaNote({
        time: t + n.dt,
        freq: n.freq,
        gain: 0.145,
        duration: 0.68,
        pan: n.pan,
        reverbSend: 0.46,
        sparkle: 0.28
      });
    }

    // --- Phrase 3 (0.58s): Grand Luminous Resolution (Dmaj9) ---
    const climaxT = t + 0.58;

    // Deep velvet bass + warm orchestral pad foundation (open, consonant Dmaj9)
    const padChord = [
      { freq: 146.83, gain: 0.11,  pan: 0.0,   peak: 820 },  // D3 (rich anchor)
      { freq: 220.00, gain: 0.08,  pan: -0.32, peak: 1120 }, // A3 (perfect 5th)
      { freq: 329.63, gain: 0.062, pan: 0.34,  peak: 1350 }, // E4 (warm major 9th)
      { freq: 369.99, gain: 0.066, pan: -0.44, peak: 1550 }, // F#4 (radiant 3rd)
      { freq: 554.37, gain: 0.038, pan: 0.44,  peak: 1750 }  // C#5 (soft major 7th glow)
    ];

    for (const p of padChord) {
      this._playWarmPadVoice({
        time: climaxT,
        freq: p.freq,
        gain: p.gain,
        attack: 0.12,
        hold: 0.48,
        release: 1.35,
        pan: p.pan,
        cutoffStart: 420,
        cutoffPeak: p.peak,
        reverbSend: 0.56
      });
    }

    // Rolled crystalline celesta resolution chord (wide lush stereo, zero dissonant rub)
    const climaxChord = [
      { freq: 587.33,  dt: 0.00,  gain: 0.125, pan: -0.42 }, // D5
      { freq: 739.99,  dt: 0.026, gain: 0.118, pan: -0.20 }, // F#5
      { freq: 880.00,  dt: 0.052, gain: 0.122, pan: 0.05 },  // A5
      { freq: 1174.66, dt: 0.082, gain: 0.14,  pan: 0.26 },  // D6 (soaring tonic crown)
      { freq: 1479.98, dt: 0.114, gain: 0.095, pan: 0.0 }    // F#6 (radiant harmonic bloom)
    ];

    for (const c of climaxChord) {
      this._playCelestaNote({
        time: climaxT + c.dt,
        freq: c.freq,
        gain: c.gain,
        duration: 1.45,
        pan: c.pan,
        reverbSend: 0.54,
        sparkle: 0.34,
        detuneCents: 3.0
      });
    }

    // Sparkling stardust glass-chime tail (scales gracefully with stars earned)
    const sparkles = starTier >= 3
      ? [
          { freq: 1318.51, dt: 0.24, pan: -0.48, gain: 0.085 }, // E6
          { freq: 1479.98, dt: 0.34, pan: 0.46,  gain: 0.09 },  // F#6
          { freq: 1760.00, dt: 0.45, pan: -0.28, gain: 0.082 }, // A6
          { freq: 2349.32, dt: 0.58, pan: 0.24,  gain: 0.068 }  // D7 crystal star
        ]
      : starTier === 2
        ? [
            { freq: 1318.51, dt: 0.26, pan: -0.36, gain: 0.078 },
            { freq: 1479.98, dt: 0.38, pan: 0.36,  gain: 0.082 }
          ]
        : [
            { freq: 1479.98, dt: 0.28, pan: 0.22,  gain: 0.072 }
          ];

    for (const s of sparkles) {
      this._playCelestaNote({
        time: climaxT + s.dt,
        freq: s.freq,
        gain: s.gain,
        duration: 1.15,
        pan: s.pan,
        reverbSend: 0.62,
        sparkle: 0.2,
        detuneCents: 2.0
      });
    }
  }

  // -------------------------------------------------------------------------
  // 8. COMBO CHIME — Ascending D Major Pentatonic Kalimba / Glass Ping
  // -------------------------------------------------------------------------
  playComboChime(combo = 2, options = {}) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const { pan = 0 } = options;
    const t = this._now();
    const idx = clamp(combo - 2, 0, D_MAJOR_PENTATONIC.length - 1);
    const freq = D_MAJOR_PENTATONIC[idx];

    this._playCelestaNote({
      time: t,
      freq,
      gain: 0.175,
      duration: 0.44,
      pan: clamp(pan, -0.5, 0.5),
      reverbSend: 0.34,
      sparkle: 0.28
    });

    // Add an uplifting shimmering fifth/octave harmonic on streaks >= 3
    if (combo >= 3) {
      this._playCelestaNote({
        time: t + 0.045,
        freq: freq * (combo >= 5 ? 1.5 : 1.25),
        gain: 0.105,
        duration: 0.48,
        pan: clamp(pan + 0.18, -0.65, 0.65),
        reverbSend: 0.42,
        sparkle: 0.3
      });
    }
  }

  // -------------------------------------------------------------------------
  // 9. MYSTERY REVEAL — Alchemical Crystalline Shimmer Sweep
  // -------------------------------------------------------------------------
  playReveal(options = {}) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const { pan = 0 } = options;
    const t = this._now();

    // Ethereal reverse-breath pigment reveal shimmer
    this._playNoiseBurst({
      time: t,
      duration: 0.32,
      attack: 0.14,
      gain: 0.05,
      filterType: 'bandpass',
      freqStart: 1200,
      freqEnd: 4600,
      q: 2.2,
      pan,
      reverbSend: 0.52
    });

    // Sparkling D-major crystal cascade
    const notes = [880.00, 987.77, 1174.66, 1479.98, 1760.00];
    notes.forEach((freq, idx) => {
      const spreadPan = clamp(pan + (idx - 2) * 0.15, -0.7, 0.7);
      this._playCelestaNote({
        time: t + idx * 0.044,
        freq,
        gain: 0.105,
        duration: 0.56,
        pan: spreadPan,
        reverbSend: 0.48,
        sparkle: 0.35,
        detuneCents: 2.0
      });
    });
  }

  // -------------------------------------------------------------------------
  // 10. UNLOCK BOTTLE — Crisp Clasp Unlatch + Radiant Crystal Triad
  // -------------------------------------------------------------------------
  playUnlock(options = {}) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const { pan = 0 } = options;
    const t = this._now();

    // Tactile brass/glass latch double-click
    this._playNoiseBurst({
      time: t,
      duration: 0.014,
      attack: 0.001,
      gain: 0.11,
      filterType: 'bandpass',
      freqStart: 2600,
      q: 3.5,
      pan,
      reverbSend: 0.16
    });

    this._playGlassModal({
      time: t,
      freq: 1046.5,
      gain: 0.08,
      duration: 0.065,
      attack: 0.002,
      brightness: 0.35,
      pan,
      reverbSend: 0.18
    });

    this._playNoiseBurst({
      time: t + 0.042,
      duration: 0.018,
      attack: 0.001,
      gain: 0.125,
      filterType: 'bandpass',
      freqStart: 3600,
      q: 3.2,
      pan,
      reverbSend: 0.2
    });

    // Blooming unlock crystal chord (F#5, A5, D6, F#6)
    const notes = [739.99, 880.00, 1174.66, 1479.98];
    notes.forEach((freq, idx) => {
      this._playCelestaNote({
        time: t + 0.055 + idx * 0.048,
        freq,
        gain: 0.13,
        duration: 0.62,
        pan: clamp(pan + (idx - 1.5) * 0.14, -0.65, 0.65),
        reverbSend: 0.44,
        sparkle: 0.3
      });
    });
  }

  // -------------------------------------------------------------------------
  // 11. UNDO — Velvety Reverse-Flow Double-Tap
  // -------------------------------------------------------------------------
  playUndo() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const t = this._now();

    // Soft reverse-air brush
    this._playNoiseBurst({
      time: t,
      duration: 0.11,
      attack: 0.045,
      gain: 0.052,
      filterType: 'bandpass',
      freqStart: 1300,
      freqEnd: 580,
      q: 1.8,
      pan: 0,
      reverbSend: 0.22
    });

    // Warm descending wooden/glass interval (E5 -> B4)
    this._playGlassModal({
      time: t,
      freq: 659.25,
      gain: 0.155,
      duration: 0.12,
      attack: 0.003,
      brightness: 0.08,
      pan: 0.12,
      reverbSend: 0.2
    });

    this._playGlassModal({
      time: t + 0.055,
      freq: 493.88,
      gain: 0.165,
      duration: 0.16,
      attack: 0.003,
      brightness: 0.06,
      pan: -0.12,
      reverbSend: 0.24
    });
  }

  // -------------------------------------------------------------------------
  // 12. ERROR / INVALID — Polite Tactile Muted Glass Double-Thud
  //     (Replaces abrasive retro sawtooth buzz!)
  // -------------------------------------------------------------------------
  playError(options = {}) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    const { pan = 0 } = options;
    const ctx = this.ctx;
    const t = this._now();

    const knocks = [
      { dt: 0.0, startF: 205, endF: 142, gain: 0.21 },
      { dt: 0.072, startF: 168, endF: 118, gain: 0.18 }
    ];

    for (const k of knocks) {
      const startT = t + k.dt;

      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(k.startF, startT);
      osc.frequency.exponentialRampToValueAtTime(k.endF, startT + 0.058);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, startT);
      filter.Q.value = 1.2;

      env.gain.setValueAtTime(0.0001, startT);
      env.gain.linearRampToValueAtTime(k.gain, startT + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, startT + 0.072);

      osc.connect(filter);
      filter.connect(env);
      this._connectVoice(env, { pan, reverbSend: 0.12 });

      osc.start(startT);
      osc.stop(startT + 0.085);

      // Muted glass contact tap
      this._playNoiseBurst({
        time: startT,
        duration: 0.012,
        attack: 0.0015,
        gain: 0.045,
        filterType: 'lowpass',
        freqStart: 750,
        q: 0.9,
        pan,
        reverbSend: 0.08
      });
    }
  }
}

export const soundManager = new SoundManager();
