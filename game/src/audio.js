// All sound is synthesised with WebAudio: engine hum, drift squeal,
// item chimes and a little pentatonic market tune. No audio files.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.musicTimer = 0;
    this.noteStep = 0;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // A buzzy little two-stroke: sawtooth through a low-pass filter.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 700;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  engine(speedRatio, drifting, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const target = racing ? 0.05 + speedRatio * 0.05 : 0;
    this.engineGain.gain.setTargetAtTime(target, t, 0.08);
    this.engineOsc.frequency.setTargetAtTime(70 + speedRatio * 210 + (drifting ? 26 : 0), t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(500 + speedRatio * 1400, t, 0.08);
  }

  blip(freq, dur = 0.14, type = 'sine', gain = 0.16, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur = 0.25, gain = 0.2, freq = 900) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master);
    src.start(t);
  }

  countBeep(final) { this.blip(final ? 880 : 440, final ? 0.45 : 0.18, 'square', 0.12); }
  pickup() { this.blip(660, 0.1, 'sine', 0.16); setTimeout(() => this.blip(990, 0.16, 'sine', 0.16), 70); }
  boost() { this.noise(0.4, 0.14, 1400); this.blip(300, 0.4, 'sawtooth', 0.07, 900); }
  shield() { this.blip(520, 0.3, 'sine', 0.14, 780); }
  launch() { this.noise(0.3, 0.12, 2000); this.blip(900, 0.3, 'sine', 0.1, 300); }
  pop() { this.noise(0.35, 0.28, 500); this.blip(180, 0.3, 'triangle', 0.2, 60); }
  spin() { this.blip(700, 0.5, 'sine', 0.15, 160); }
  thud() { this.noise(0.12, 0.18, 300); }
  lap() { [523, 659, 784].forEach((f, i) => setTimeout(() => this.blip(f, 0.2, 'triangle', 0.16), i * 110)); }
  fanfare() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => this.blip(f, 0.32, 'triangle', 0.18), i * 150)); }

  // Gentle market tune while racing: pentatonic plucks on a soft pulse.
  music(dt, racing) {
    if (!this.ctx || this.muted || !racing) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 0.24;
    const scale = [392, 440, 523, 587, 659, 784];
    const pattern = [0, 2, 4, 3, 2, 4, 5, 4, 2, 1, 2, 0, 1, 2, 3, 2];
    const note = scale[pattern[this.noteStep % pattern.length]];
    this.noteStep++;
    this.blip(note, 0.22, 'triangle', 0.045);
    if (this.noteStep % 8 === 0) this.blip(196, 0.5, 'sine', 0.06);
  }
}
