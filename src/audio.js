// FIRST BEAK — all sound is synthesized with WebAudio: gobbles, wing flaps,
// boot steps, oven hiss, knife swishes, alarm stings and a simple plucked
// music loop. No audio files, so the game stays fully offline.

export class SoundKit {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicTimer = null;
    this.muted = false;
  }

  // Browsers only allow audio after a gesture; the Start click calls this.
  unlock() {
    if (this.ctx) { this.ctx.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startMusicLoop();
  }

  tone(freq, dur, { type = 'sine', gain = 0.2, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noise(dur, { gain = 0.15, freq = 1200, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
  }

  gobble() { // the turkey's voice: a fast warbling burst
    for (let i = 0; i < 5; i++) {
      this.tone(620 + Math.random() * 160, 0.07, { type: 'sawtooth', gain: 0.10, delay: i * 0.075, slideTo: 340 });
    }
    this.noise(0.3, { gain: 0.05, freq: 900 });
  }

  squawk() { this.tone(880, 0.22, { type: 'square', gain: 0.16, slideTo: 220 }); this.gobble(); }
  flap() { this.noise(0.16, { gain: 0.10, freq: 500 }); }
  peck() { this.noise(0.06, { gain: 0.18, freq: 2400 }); this.tone(180, 0.06, { gain: 0.12 }); }
  bootStep(run) { this.tone(run ? 68 : 58, 0.09, { type: 'sine', gain: 0.20, slideTo: 40 }); }
  turkeyStep() { this.noise(0.04, { gain: 0.05, freq: 1600 }); }
  knifeSwish() { this.noise(0.18, { gain: 0.16, freq: 3400 }); }
  ovenHiss() { this.noise(0.5, { gain: 0.10, freq: 700 }); }
  cornPop() { this.tone(740, 0.08, { type: 'triangle', gain: 0.16, slideTo: 1180 }); }
  spottedSting() {
    this.tone(196, 0.28, { type: 'sawtooth', gain: 0.16 });
    this.tone(185, 0.34, { type: 'sawtooth', gain: 0.16, delay: 0.16 });
  }
  lostHim() { this.tone(520, 0.12, { type: 'triangle', gain: 0.12, slideTo: 760 }); }
  heartbeat() { this.tone(52, 0.1, { gain: 0.30, slideTo: 38 }); this.tone(48, 0.09, { gain: 0.22, delay: 0.16, slideTo: 36 }); }
  caughtSting() {
    this.tone(392, 0.3, { type: 'triangle', gain: 0.18 });
    this.tone(330, 0.3, { type: 'triangle', gain: 0.18, delay: 0.28 });
    this.tone(262, 0.7, { type: 'triangle', gain: 0.18, delay: 0.56 });
  }
  escapedFanfare() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', gain: 0.16, delay: i * 0.13 }));
  }

  // A slow banjo-ish pluck loop: two bars of simple autumn chords.
  startMusicLoop() {
    if (!this.ctx || this.musicTimer) return;
    const chords = [[220, 277, 330], [175, 220, 262], [196, 247, 294], [165, 220, 277]];
    let bar = 0;
    const playBar = () => {
      if (!this.ctx) return;
      const notes = chords[bar % chords.length];
      notes.forEach((f, i) => this.tone(f, 0.4, { type: 'triangle', gain: 0.045, delay: i * 0.19 }));
      this.tone(notes[0] / 2, 0.7, { type: 'sine', gain: 0.05 });
      bar++;
    };
    playBar();
    this.musicTimer = setInterval(playBar, 2400);
  }
}
