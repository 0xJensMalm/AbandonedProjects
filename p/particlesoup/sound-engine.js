/**
 * sound-engine.js — Reactive ambient synthesizer driven by particle stats.
 *
 * Each species gets: detuned osc pair + sub osc → filter → panner → voice gain → bus
 * Master bus: dry split + convolution reverb → compressor → master gain → out
 *
 * Key design decisions:
 * - Pitch shifts by full octaves based on avg velocity (not semitones)
 * - Asymmetric lerp: attack fast, release slow
 * - Velocity variance drives detune (chaos → dissonance, order → unison)
 * - Stereo panning per species
 * - Tremolo rate driven by density change rate
 * - Filter sweeps full range 80Hz–18kHz
 */

const MAX_VOICES = 8;

const SCALES = {
  pentatonic:    [0, 2, 4, 7, 9],
  minor:         [0, 2, 3, 5, 7, 8, 10],
  wholeTone:     [0, 2, 4, 6, 8, 10],
  dorian:        [0, 2, 3, 5, 7, 9, 10],
  chromatic:     [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  overtone:      [0, 2, 4, 6, 7, 9, 10],
};

// Pan positions spread across stereo field
const PANS = [-0.8, 0.8, -0.4, 0.4, -0.65, 0.65, -0.2, 0.2];

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class SoundEngine {

  constructor() {
    this.ctx = null;
    this.isInitialized = false;
    this.enabled = false;

    this.voices = [];
    this.masterGain = null;
    this.compressor = null;
    this.dryGain = null;
    this.wetGain = null;
    this.convolver = null;
    this.preBus = null;

    // Settings
    this.volume = 0.5;
    this.scaleName = 'pentatonic';
    this.octave = 0;
    this.drift = 0.3;
    this.reverb = 0.4;
    this.reactivity = 0.5;
    this.brightness = 0.5;
    this.warmth = 0.5;

    // Smoothing state per voice
    this.targets = [];
    this.currents = [];
    this.prevCounts = new Float32Array(MAX_VOICES); // for tremolo rate
    for (let i = 0; i < MAX_VOICES; i++) {
      this.targets.push({ gain: 0, cutoff: 200, detune: 5, freqMult: 1, tremoloRate: 0 });
      this.currents.push({ gain: 0, cutoff: 200, detune: 5, freqMult: 1, tremoloRate: 0 });
    }

    // Drift phases (slow random pitch wobble per voice)
    this.driftPhases = new Float32Array(MAX_VOICES);
    this.tremoloPhases = new Float32Array(MAX_VOICES);
    for (let i = 0; i < MAX_VOICES; i++) {
      this.driftPhases[i] = Math.random() * Math.PI * 2;
      this.tremoloPhases[i] = Math.random() * Math.PI * 2;
    }

    // Base frequencies per voice (from scale, updated on scale/octave change)
    this.baseFreqs = new Float32Array(MAX_VOICES).fill(220);
  }

  // ── Initialisation ──────────────────────────────────────────────────────

  init() {
    if (this.isInitialized) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      console.warn('AudioContext failed:', e);
      return;
    }
    this._buildMasterBus();
    this._buildVoices();
    this._assignNotes();
    this.isInitialized = true;
  }

  _buildMasterBus() {
    const ctx = this.ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.volume;
    this.masterGain.connect(ctx.destination);

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -18;
    this.compressor.knee.value = 20;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.001;
    this.compressor.release.value = 0.15;
    this.compressor.connect(this.masterGain);

    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 1 - this.reverb * 0.5;
    this.dryGain.connect(this.compressor);

    this.convolver = ctx.createConvolver();
    this.convolver.buffer = this._generateIR();

    this.wetGain = ctx.createGain();
    this.wetGain.gain.value = this.reverb;
    this.convolver.connect(this.wetGain);
    this.wetGain.connect(this.compressor);

    // All voices connect here; splits to dry + wet
    this.preBus = ctx.createGain();
    this.preBus.gain.value = 1;
    this.preBus.connect(this.dryGain);
    this.preBus.connect(this.convolver);
  }

  _generateIR() {
    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const duration = 3.0;
    const len = Math.floor(sr * duration);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        if (t < 0.012) { d[i] = 0; continue; }
        const env = Math.exp(-2.8 * t / duration);
        // Small early reflections burst
        const early = t < 0.1 ? (1 + 2 * Math.exp(-40 * t)) : 1;
        d[i] = (Math.random() * 2 - 1) * env * early * 0.4;
      }
    }
    return buf;
  }

  _buildVoices() {
    const ctx = this.ctx;
    this.voices = [];

    for (let i = 0; i < MAX_VOICES; i++) {
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = 0;

      // Tremolo (amplitude modulation node)
      const tremoloGain = ctx.createGain();
      tremoloGain.gain.value = 1;
      tremoloGain.connect(voiceGain);

      // Stereo panner
      const panner = ctx.createStereoPanner();
      panner.pan.value = PANS[i] || 0;
      voiceGain.connect(panner);
      panner.connect(this.preBus);

      // Lowpass filter
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 200;
      filter.Q.value = 1.2;
      filter.connect(tremoloGain);

      // Oscillator 1 (primary)
      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.value = 220;
      osc1.connect(filter);
      osc1.start();

      // Oscillator 2 (slightly detuned for chorus/width)
      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.value = 220;
      osc2.detune.value = 7;
      osc2.connect(filter);
      osc2.start();

      // Sub oscillator (one octave down, adds weight)
      const oscSub = ctx.createOscillator();
      oscSub.type = 'triangle';
      oscSub.frequency.value = 110;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.15;
      oscSub.connect(subGain);
      subGain.connect(filter);
      oscSub.start();

      this.voices.push({ osc1, osc2, oscSub, subGain, filter, tremoloGain, voiceGain, panner });
    }
  }

  _assignNotes() {
    if (!this.isInitialized) return;
    const scale = SCALES[this.scaleName] || SCALES.pentatonic;
    // Spread species across 2 octaves for more timbral variety
    const baseNote = 36 + this.octave * 12; // C2 + offset — lower and richer

    for (let i = 0; i < MAX_VOICES; i++) {
      const octaveShift = Math.floor(i / scale.length);
      const noteInScale = scale[i % scale.length];
      const midi = baseNote + noteInScale + octaveShift * 12;
      this.baseFreqs[i] = midiToFreq(midi);

      // Apply immediately if voice is silent
      if (this.currents[i].gain < 0.001) {
        const v = this.voices[i];
        if (v) {
          v.osc1.frequency.value = this.baseFreqs[i];
          v.osc2.frequency.value = this.baseFreqs[i];
          v.oscSub.frequency.value = this.baseFreqs[i] * 0.5;
        }
      }
    }
  }

  // ── Public setters ───────────────────────────────────────────────────────

  setEnabled(on) {
    this.enabled = on;
    if (!this.ctx) return;
    if (on) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } else {
      // tick() returns early when disabled, so Web Audio nodes must be silenced directly
      const t = this.ctx.currentTime;
      for (let i = 0; i < MAX_VOICES; i++) {
        this.targets[i].gain = 0;
        this.currents[i].gain = 0;
        const v = this.voices[i];
        if (v) {
          v.voiceGain.gain.cancelScheduledValues(t);
          v.voiceGain.gain.setTargetAtTime(0, t, 0.04);
        }
      }
    }
  }

  setVolume(v) {
    this.volume = v;
    if (this.masterGain) this.masterGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  setScale(name) {
    if (SCALES[name]) { this.scaleName = name; this._assignNotes(); }
  }

  setOctave(v) { this.octave = v; this._assignNotes(); }

  setDrift(v) { this.drift = v; }

  setReactivity(v) { this.reactivity = v; }

  setBrightness(v) { this.brightness = v; }

  setWarmth(v) {
    this.warmth = v;
    if (!this.voices.length) return;
    const type = v < 0.33 ? 'sine' : v < 0.66 ? 'triangle' : 'sawtooth';
    const subLevel = 0.05 + v * 0.35;
    for (const voice of this.voices) {
      if (voice.osc1.type !== type) voice.osc1.type = type;
      if (voice.osc2.type !== type) voice.osc2.type = type;
      voice.subGain.gain.setTargetAtTime(subLevel, this.ctx.currentTime, 0.2);
    }
  }

  setReverb(v) {
    this.reverb = v;
    if (!this.wetGain) return;
    this.wetGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1);
    this.dryGain.gain.setTargetAtTime(1 - v * 0.5, this.ctx.currentTime, 0.1);
  }

  // ── Core update (called every ~6 frames with fresh stats) ───────────────

  update(speciesStats, numSpecies) {
    if (!this.enabled || !this.isInitialized) return;

    for (let i = 0; i < MAX_VOICES; i++) {
      if (i >= numSpecies || !speciesStats[i]) {
        this.targets[i].gain = 0;
        continue;
      }
      const s = speciesStats[i];

      // ── Gain: how many of this species are visible, normalised generously
      // 50 particles = audible, 500 = full voice
      const countNorm = Math.min(1, s.count / 400);
      this.targets[i].gain = countNorm * 0.45;

      // ── Frequency multiplier: velocity shifts pitch by up to 2 octaves
      // avgVelocity ~ 0 (still) → 1× (base pitch)
      // avgVelocity ~ 5 (active) → 2× (one octave up)
      // avgVelocity ~ 10+ (fast) → 4× (two octaves up)
      const velNorm = Math.min(1, s.avgVelocity / 8);
      const octaveShift = velNorm * 2; // 0–2 octaves
      this.targets[i].freqMult = Math.pow(2, octaveShift);

      // ── Filter cutoff: velocity → brightness, modulated by brightness slider
      // Slow = deep dark drone (100Hz), fast = bright shimmer (up to 12kHz)
      const maxCutoff = 500 + this.brightness * 11500;
      const velCutoff = 100 + Math.pow(velNorm, 1.5) * maxCutoff;
      this.targets[i].cutoff = velCutoff;

      // ── Detune: velocity variance → dissonance
      // Low variance (particles moving together) → tight unison (~5 cents)
      // High variance (chaos) → wide chorus (up to 80 cents)
      const variance = s.velocityVariance || 0;
      const varianceNorm = Math.min(1, variance / 6);
      this.targets[i].detune = 3 + varianceNorm * 80;

      // ── Tremolo: rate driven by rate of change of count (clustering events)
      const countDelta = Math.abs(s.count - this.prevCounts[i]);
      const tremoloRate = Math.min(8, countDelta * 0.3); // 0–8 Hz
      this.targets[i].tremoloRate = tremoloRate;
      this.prevCounts[i] = s.count;
    }
  }

  // ── Per-frame smoothing + audio node writes ──────────────────────────────

  tick() {
    if (!this.enabled || !this.isInitialized) return;
    const t = this.ctx.currentTime;

    for (let i = 0; i < MAX_VOICES; i++) {
      const cur = this.currents[i];
      const tgt = this.targets[i];
      const voice = this.voices[i];

      // Asymmetric lerp: attack faster than release
      const base = 0.02 + this.reactivity * 0.25;
      const attackLerp = base;
      const releaseLerp = base * 0.25;

      cur.gain = cur.gain + (tgt.gain - cur.gain) * (tgt.gain > cur.gain ? attackLerp : releaseLerp);
      cur.cutoff = cur.cutoff + (tgt.cutoff - cur.cutoff) * base;
      cur.detune = cur.detune + (tgt.detune - cur.detune) * base;
      cur.freqMult = cur.freqMult + (tgt.freqMult - cur.freqMult) * base * 0.5; // freq changes slowly
      cur.tremoloRate = cur.tremoloRate + (tgt.tremoloRate - cur.tremoloRate) * base;

      // Drift: slow sine wobble on pitch (independent per voice)
      this.driftPhases[i] += 0.003 + i * 0.0004;
      const driftCents = Math.sin(this.driftPhases[i]) * this.drift * 60;

      // Tremolo: amplitude pulsing at cur.tremoloRate Hz
      const dt = 1 / 60; // approximate frame time
      this.tremoloPhases[i] += cur.tremoloRate * dt * Math.PI * 2;
      const tremoloAmt = cur.tremoloRate > 0.1 ? 0.15 * Math.sin(this.tremoloPhases[i]) : 0;

      // Compute final frequency
      const baseFreq = this.baseFreqs[i];
      const finalFreq = baseFreq * cur.freqMult;

      // Apply to audio nodes
      const smooth = 0.08;
      voice.osc1.frequency.setTargetAtTime(finalFreq, t, smooth);
      voice.osc1.detune.setTargetAtTime(driftCents, t, smooth);
      voice.osc2.frequency.setTargetAtTime(finalFreq, t, smooth);
      voice.osc2.detune.setTargetAtTime(cur.detune + driftCents, t, smooth);
      voice.oscSub.frequency.setTargetAtTime(finalFreq * 0.5, t, smooth);
      voice.filter.frequency.setTargetAtTime(Math.max(60, cur.cutoff), t, smooth);

      // Tremolo applied to tremoloGain
      voice.tremoloGain.gain.setTargetAtTime(1 + tremoloAmt, t, 0.02);

      // Final voice gain
      voice.voiceGain.gain.setTargetAtTime(Math.max(0, cur.gain), t, 0.05);
    }
  }

  dispose() {
    if (this.ctx) { this.ctx.close(); this.ctx = null; }
    this.voices = [];
    this.isInitialized = false;
    this.enabled = false;
  }
}
