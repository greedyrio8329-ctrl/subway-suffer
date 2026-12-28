// ---------------------------------------------------------------------------
// SUBWAY SUFFER — fully procedural soundtrack + sfx (no samples, pure WebAudio)
// ---------------------------------------------------------------------------
import { clamp, rand } from './util.js';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class Sound {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this.bpm = 134;
    this.step = 0;
    this.nextNoteTime = 0;
    this.timer = 0;
    this.intensity = 0;
    this.playing = false;
    this.musicGainValue = 0.5;
  }

  init() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    let ctx;
    try {
      ctx = new AC({ latencyHint: 'interactive' });
    } catch (e) {
      ctx = new AC();
    }
    this.ctx = ctx;

    // ---- master chain -----------------------------------------------------
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -15;
    comp.knee.value = 18;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    this.master.connect(comp);
    comp.connect(limiter);
    limiter.connect(ctx.destination);

    this.music = ctx.createGain();
    this.music.gain.value = this.musicGainValue;
    this.music.connect(this.master);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.95;
    this.sfxBus.connect(this.master);

    // ---- reverb -----------------------------------------------------------
    const conv = ctx.createConvolver();
    conv.buffer = this._impulse(1.9, 2.6);
    this.rev = ctx.createGain();
    this.rev.gain.value = 0.42;
    this.rev.connect(conv);
    conv.connect(this.master);
    const revSend = ctx.createGain();
    revSend.gain.value = 1;
    this.revSend = revSend;
    revSend.connect(this.rev);

    // ---- ping-pong-ish delay ---------------------------------------------
    const delay = ctx.createDelay(1.5);
    delay.delayTime.value = (60 / this.bpm) * 0.75;
    const fb = ctx.createGain();
    fb.gain.value = 0.3;
    const dOut = ctx.createGain();
    dOut.gain.value = 0.34;
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(dOut);
    dOut.connect(this.master);
    dOut.connect(revSend);
    this.delay = delay;

    // ---- shared noise buffer ---------------------------------------------
    const len = Math.floor(ctx.sampleRate * 2);
    const nb = ctx.createBuffer(1, len, ctx.sampleRate);
    const nd = nb.getChannelData(0);
    for (let i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;

    // ---- saturation curve -------------------------------------------------
    const n = 1024;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * 2.6) * 0.92;
    }
    this.shaper = ctx.createWaveShaper();
    this.shaper.curve = curve;
    this.shaper.oversample = '2x';

    this.ready = true;
    this.nextNoteTime = ctx.currentTime + 0.15;
    this.timer = setInterval(() => this._schedule(), 25);
    return true;
  }

  _impulse(seconds, decay) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const early = i < rate * 0.02 ? 0 : 1;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * early * (c === 0 ? 1 : 0.94);
      }
    }
    return buf;
  }

  resume() {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    if (!this.ctx) return;
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.05);
  }

  setMood(v) {
    this.intensity = clamp(v, 0, 1);
  }

  // ---------------------------------------------------------------- voices
  _noise(t, dur) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    src.start(t);
    src.stop(t + dur + 0.02);
    return src;
  }

  _env(param, t, a, d, peak = 1, curve = 'exp') {
    param.cancelScheduledValues(t);
    param.setValueAtTime(0.0001, t);
    param.linearRampToValueAtTime(peak, t + a);
    if (curve === 'exp') param.exponentialRampToValueAtTime(0.0001, t + a + d);
    else param.linearRampToValueAtTime(0, t + a + d);
  }

  kick(t, gain = 1) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(165, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    this._env(g.gain, t, 0.002, 0.26, 0.9 * gain);
    o.connect(g);
    g.connect(this.music);
    o.start(t);
    o.stop(t + 0.32);
    // click
    const n = this._noise(t, 0.03);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 900;
    const ng = ctx.createGain();
    this._env(ng.gain, t, 0.001, 0.03, 0.18 * gain);
    n.connect(hp);
    hp.connect(ng);
    ng.connect(this.music);
  }

  snare(t, gain = 1) {
    const ctx = this.ctx;
    const n = this._noise(t, 0.24);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1700;
    bp.Q.value = 0.7;
    const g = ctx.createGain();
    this._env(g.gain, t, 0.002, 0.2, 0.42 * gain);
    n.connect(bp);
    bp.connect(g);
    g.connect(this.music);
    g.connect(this.revSend);
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.1);
    const og = ctx.createGain();
    this._env(og.gain, t, 0.002, 0.1, 0.22 * gain);
    o.connect(og);
    og.connect(this.music);
    o.start(t);
    o.stop(t + 0.16);
  }

  hat(t, open = false, gain = 1) {
    const ctx = this.ctx;
    const n = this._noise(t, open ? 0.3 : 0.09);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 8200;
    const g = ctx.createGain();
    this._env(g.gain, t, 0.001, open ? 0.24 : 0.045, 0.13 * gain);
    n.connect(hp);
    hp.connect(g);
    g.connect(this.music);
    if (open) g.connect(this.revSend);
  }

  bass(t, freq, dur, gain = 1) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(220, t + dur);
    lp.Q.value = 6;
    this._env(g.gain, t, 0.006, dur, 0.4 * gain);
    const o1 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.value = freq;
    const o2 = ctx.createOscillator();
    o2.type = 'square';
    o2.frequency.value = freq / 2;
    const g2 = ctx.createGain();
    g2.gain.value = 0.5;
    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(g);
    g.connect(this.music);
    g.connect(this.shaper);
    o1.start(t);
    o2.start(t);
    o1.stop(t + dur + 0.05);
    o2.stop(t + dur + 0.05);
  }

  lead(t, freq, dur, gain = 1) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(4200, t);
    lp.frequency.exponentialRampToValueAtTime(1800, t + dur);
    this._env(g.gain, t, 0.008, dur, 0.14 * gain);
    [0, 7].forEach((det) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 0.05);
    });
    lp.connect(g);
    g.connect(this.music);
    g.connect(this.delay);
    g.connect(this.revSend);
  }

  pad(t, freqs, dur) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.5);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1500;
    freqs.forEach((f, i) => {
      [-6, 6].forEach((det) => {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = det + i;
        o.connect(lp);
        o.start(t);
        o.stop(t + dur + 0.1);
      });
    });
    lp.connect(g);
    g.connect(this.music);
    g.connect(this.revSend);
  }

  stab(t, freqs, gain = 1) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    this._env(g.gain, t, 0.004, 0.22, 0.13 * gain);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(5200, t);
    lp.frequency.exponentialRampToValueAtTime(900, t + 0.2);
    freqs.forEach((f) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(lp);
      o.start(t);
      o.stop(t + 0.3);
    });
    lp.connect(g);
    g.connect(this.music);
    g.connect(this.revSend);
  }

  // -------------------------------------------------------------- schedule
  _schedule() {
    if (!this.ready || !this.playing) return;
    const ctx = this.ctx;
    if (ctx.state === 'suspended') return;
    const sixteenth = 60 / this.bpm / 4;
    while (this.nextNoteTime < ctx.currentTime + 0.16) {
      this._playStep(this.step, this.nextNoteTime);
      this.step = (this.step + 1) % 64;
      this.nextNoteTime += sixteenth;
    }
  }

  _playStep(step, t) {
    const bar = Math.floor(step / 16) % 4;
    const s = step % 16;
    const prog = [
      { root: 45, notes: [57, 60, 64, 69] }, // Am
      { root: 41, notes: [53, 57, 60, 65] }, // F
      { root: 48, notes: [55, 60, 64, 67] }, // C
      { root: 43, notes: [55, 59, 62, 67] }, // G
    ][bar];
    const rootMidi = prog.root;
    const I = this.intensity;
    const rootF = mtof(rootMidi);

    // drums
    if (s === 0 || s === 6 || s === 8 || s === 14) this.kick(t, s === 0 ? 1 : 0.8);
    if (s === 4 || s === 12) this.snare(t, 1);
    if (I > 0.4 && (s === 13 || s === 15) && bar === 3) this.snare(t, 0.5);
    if (s % 2 === 0) this.hat(t, s === 14, s % 4 === 0 ? 1 : 0.6);
    if (I > 0.55 && s % 2 === 1) this.hat(t, false, 0.35);
    if (I > 0.75 && s === 15) this.hat(t, true, 0.9);

    // bass
    const bassPat = [0, 0, -1, 0, -1, -1, 7, -1, 0, -1, 12, -1, 7, -1, 12, -1];
    const bo = bassPat[s];
    if (bo >= 0) {
      const oct = s === 10 || s === 14 ? 12 : 0;
      this.bass(t, mtof(rootMidi - 12 + bo + oct), 0.16, s === 0 ? 1 : 0.8);
    }

    // lead riff — 8th notes
    const riff = [
      [69, 72, 76, 72, 69, 67, 64, 67],
      [65, 69, 72, 69, 65, 64, 60, 64],
      [72, 76, 79, 76, 72, 71, 67, 71],
      [67, 71, 74, 71, 67, 65, 62, 65],
    ][bar];
    if (s % 2 === 0) {
      const idx = s / 2;
      const accent = idx % 2 === 0 ? 1 : 0.72;
      this.lead(t, mtof(riff[idx]), 0.15, accent * (0.8 + I * 0.4));
    }

    // pads / chords
    if (s === 0) this.pad(t, prog.notes.map((m) => mtof(m)), 2.6);
    if (I > 0.6 && (s === 7 || s === 15)) this.stab(t, prog.notes.map((m) => mtof(m + 12)), 1);

    // extra tension heartbeat when the inspector is close
    if (I > 0.8 && (s === 2 || s === 10)) this.kick(t, 0.35);
  }

  startMusic() {
    if (!this.ready) return;
    this.resume();
    if (!this.playing) {
      this.playing = true;
      this.nextNoteTime = this.ctx.currentTime + 0.08;
    }
  }

  stopMusic() {
    this.playing = false;
  }

  fadeMusic(to, time = 0.6) {
    if (!this.ctx) return;
    this.music.gain.cancelScheduledValues(this.ctx.currentTime);
    this.music.gain.setTargetAtTime(to, this.ctx.currentTime, time / 3);
  }

  // ------------------------------------------------------------------- sfx
  sfx(name, opt = {}) {
    if (!this.ready || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.001;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = clamp(opt.pan || 0, -1, 1);
      pan.connect(this.sfxBus);
    }
    const out = pan || this.sfxBus;

    const blip = (type, f0, f1, dur, vol, dest = out, rev = 0) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      this._env(g.gain, t, 0.003, dur, vol);
      o.connect(g);
      g.connect(dest);
      if (rev) g.connect(this.revSend);
      o.start(t);
      o.stop(t + dur + 0.05);
      return g;
    };

    switch (name) {
      case 'coin': {
        const step = Math.min(14, opt.step || 0);
        const f = 880 * Math.pow(2, step / 12);
        blip('triangle', f, f, 0.07, 0.15);
        const tt = t + 0.055;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f * 1.5, tt);
        this._env(g.gain, tt, 0.002, 0.13, 0.12);
        o.connect(g);
        g.connect(out);
        o.start(tt);
        o.stop(tt + 0.2);
        break;
      }
      case 'jump': {
        blip('sine', 240, 720, 0.16, 0.22);
        const n = this._noise(t, 0.22);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(700, t);
        bp.frequency.exponentialRampToValueAtTime(2600, t + 0.2);
        bp.Q.value = 1.2;
        const g = ctx.createGain();
        this._env(g.gain, t, 0.01, 0.18, 0.12);
        n.connect(bp);
        bp.connect(g);
        g.connect(out);
        break;
      }
      case 'land': {
        blip('sine', 130, 48, 0.14, 0.24);
        const n = this._noise(t, 0.16);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 900;
        const g = ctx.createGain();
        this._env(g.gain, t, 0.003, 0.13, 0.16);
        n.connect(lp);
        lp.connect(g);
        g.connect(out);
        break;
      }
      case 'roll': {
        const n = this._noise(t, 0.3);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2400, t);
        bp.frequency.exponentialRampToValueAtTime(280, t + 0.28);
        bp.Q.value = 1.4;
        const g = ctx.createGain();
        this._env(g.gain, t, 0.01, 0.26, 0.16);
        n.connect(bp);
        bp.connect(g);
        g.connect(out);
        break;
      }
      case 'lane': {
        const n = this._noise(t, 0.16);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(900, t);
        hp.frequency.exponentialRampToValueAtTime(4200, t + 0.12);
        const g = ctx.createGain();
        this._env(g.gain, t, 0.005, 0.13, 0.1);
        n.connect(hp);
        hp.connect(g);
        g.connect(out);
        break;
      }
      case 'crash': {
        // body
        blip('sine', 160, 32, 0.35, 0.55, out, 1);
        const n = this._noise(t, 0.5);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(5200, t);
        lp.frequency.exponentialRampToValueAtTime(600, t + 0.4);
        const dist = ctx.createWaveShaper();
        dist.curve = this.shaper.curve;
        const g = ctx.createGain();
        this._env(g.gain, t, 0.002, 0.42, 0.5);
        n.connect(lp);
        lp.connect(dist);
        dist.connect(g);
        g.connect(out);
        g.connect(this.revSend);
        // metal clang
        [280, 431, 690].forEach((f, i) => {
          const o = ctx.createOscillator();
          const og = ctx.createGain();
          o.type = 'square';
          o.frequency.value = f;
          this._env(og.gain, t, 0.002, 0.18 + i * 0.05, 0.06);
          o.connect(og);
          og.connect(out);
          o.start(t);
          o.stop(t + 0.35);
        });
        break;
      }
      case 'power': {
        [0, 4, 7, 12].forEach((semi, i) => {
          const tt = t + i * 0.055;
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(mtof(72 + semi), tt);
          this._env(g.gain, tt, 0.004, 0.2, 0.14);
          o.connect(g);
          g.connect(out);
          g.connect(this.revSend);
          o.start(tt);
          o.stop(tt + 0.3);
        });
        break;
      }
      case 'milestone': {
        [0, 7, 12, 19].forEach((semi, i) => {
          const tt = t + i * 0.075;
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'sawtooth';
          o.frequency.setValueAtTime(mtof(64 + semi), tt);
          this._env(g.gain, tt, 0.004, 0.22, 0.09);
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 3200;
          o.connect(lp);
          lp.connect(g);
          g.connect(out);
          g.connect(this.revSend);
          o.start(tt);
          o.stop(tt + 0.3);
        });
        break;
      }
      case 'hurt': {
        blip('square', 210, 90, 0.22, 0.12);
        break;
      }
      case 'gameover': {
        [69, 64, 60, 55, 48].forEach((m, i) => {
          const tt = t + i * 0.13;
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'sawtooth';
          o.frequency.setValueAtTime(mtof(m), tt);
          o.frequency.exponentialRampToValueAtTime(mtof(m) * 0.985, tt + 0.3);
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 1800;
          this._env(g.gain, tt, 0.01, 0.34, 0.14);
          o.connect(lp);
          lp.connect(g);
          g.connect(out);
          g.connect(this.revSend);
          o.start(tt);
          o.stop(tt + 0.45);
        });
        break;
      }
      case 'horn': {
        [0, 6].forEach((semi) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'sawtooth';
          o.frequency.value = mtof(50 + semi);
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 1200;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.14, t + 0.06);
          g.gain.setValueAtTime(0.14, t + 0.35);
          g.gain.linearRampToValueAtTime(0.0001, t + 0.6);
          o.connect(lp);
          lp.connect(g);
          g.connect(out);
          g.connect(this.revSend);
          o.start(t);
          o.stop(t + 0.65);
        });
        break;
      }
      case 'heart': {
        this.kick(t, 0.5);
        setTimeout(() => this.ready && this.kick(this.ctx.currentTime + 0.01, 0.3), 130);
        break;
      }
      case 'ui': {
        blip('square', 660, 880, 0.06, 0.08);
        break;
      }
      case 'uiAlt': {
        blip('square', 440, 330, 0.08, 0.07);
        break;
      }
      case 'whoosh': {
        const n = this._noise(t, 0.6);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(300, t);
        bp.frequency.exponentialRampToValueAtTime(1800, t + 0.2);
        bp.frequency.exponentialRampToValueAtTime(200, t + 0.55);
        bp.Q.value = 0.8;
        const g = ctx.createGain();
        this._env(g.gain, t, 0.05, 0.5, 0.16);
        n.connect(bp);
        bp.connect(g);
        g.connect(out);
        break;
      }
      case 'shatter': {
        for (let i = 0; i < 7; i++) {
          const tt = t + rand(0, 0.16);
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(rand(1200, 4200), tt);
          this._env(g.gain, tt, 0.001, 0.12, 0.05);
          o.connect(g);
          g.connect(out);
          o.start(tt);
          o.stop(tt + 0.16);
        }
        break;
      }
      default:
        break;
    }
  }
}

export const sound = new Sound();
