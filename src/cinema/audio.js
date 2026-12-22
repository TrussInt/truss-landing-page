// Trilha e sons 100% sintetizados em tempo real com a Web Audio API — material original,
// sem amostras de terceiros. Três camadas:
//  A. trilha cinematográfica (pads orquestrais, drone grave, arpejo eletrônico, pulso, risers)
//  B. motor diesel 6 cilindros (frequência de combustão = rpm/60 × 3)
//  C. estrada e ambiente (rolagem dos pneus, juntas do pavimento, vento)

const midi = (n) => 440 * 2 ** ((n - 69) / 12);

// Progressão em ré menor: Dm(add9) → B♭maj7 → Fmaj7/A → Csus2
const CHORDS = [
  [50, 57, 64, 65],
  [46, 53, 57, 62],
  [45, 53, 60, 64],
  [48, 55, 62, 64],
];
const CHORD_SEC = 8;
const BPM = 84;

function noiseBuffer(ctx, seconds, type = 'white') {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (type === 'pink') {
        b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16;
      } else d[i] = w;
    }
  }
  return buf;
}

function impulse(ctx, seconds = 4.5, decay = 2.6) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay;
  }
  return buf;
}

export class CinemaAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.state = { rpm: 1350, speed: 18, closeness: 1, intensity: 0, inScene: 1 };
  }

  /** Precisa ser chamado dentro de um gesto do usuário. */
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.t0 = ctx.currentTime;

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3.5; comp.attack.value = 0.01; comp.release.value = 0.25;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.82;
    this.master.connect(comp).connect(this.analyser).connect(ctx.destination);

    this.white = noiseBuffer(ctx, 3);
    this.pink = noiseBuffer(ctx, 4, 'pink');
    this.brown = noiseBuffer(ctx, 5, 'brown');

    this.buildScore();
    this.buildEngine();
    this.buildRoad();
  }

  noise(buf) {
    const s = this.ctx.createBufferSource();
    s.buffer = buf; s.loop = true;
    s.loopStart = Math.random() * 0.5;
    s.start();
    return s;
  }

  /* ================= A. trilha ================= */
  buildScore() {
    const ctx = this.ctx;
    this.score = ctx.createGain();
    this.score.gain.value = 0.62;
    this.score.connect(this.master);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = impulse(ctx);
    const wet = ctx.createGain(); wet.gain.value = 0.85;
    this.reverb.connect(wet).connect(this.score);

    // ducking leve do pulso sobre os pads
    this.padBus = ctx.createGain();
    this.padBus.gain.value = 0.9;
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass'; this.padFilter.frequency.value = 900; this.padFilter.Q.value = 0.5;
    this.padBus.connect(this.padFilter);
    this.padFilter.connect(this.score);
    this.padFilter.connect(this.reverb);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.045;
    const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 380;
    lfo.connect(lfoAmt).connect(this.padFilter.frequency); lfo.start();

    // drone grave contínuo
    this.drone = ctx.createOscillator();
    this.drone.type = 'sine';
    this.drone.frequency.value = midi(38);
    this.drone2 = ctx.createOscillator();
    this.drone2.type = 'triangle';
    this.drone2.frequency.value = midi(38) * 2.002;
    const dg = ctx.createGain(); dg.gain.value = 0.28;
    const dg2 = ctx.createGain(); dg2.gain.value = 0.05;
    this.drone.connect(dg).connect(this.score);
    this.drone2.connect(dg2).connect(this.padFilter);
    this.drone.start(); this.drone2.start();

    // delay do arpejo
    this.arpBus = ctx.createGain(); this.arpBus.gain.value = 0;
    const dl = ctx.createDelay(2); dl.delayTime.value = (60 / BPM) * 0.75;
    const fb = ctx.createGain(); fb.gain.value = 0.38;
    const dlf = ctx.createBiquadFilter(); dlf.type = 'lowpass'; dlf.frequency.value = 2400;
    this.arpBus.connect(this.score);
    this.arpBus.connect(this.reverb);
    this.arpBus.connect(dl); dl.connect(dlf).connect(fb).connect(dl); dlf.connect(this.reverb); dlf.connect(this.score);

    this.pulseBus = ctx.createGain(); this.pulseBus.gain.value = 0;
    this.pulseBus.connect(this.score);
    this.shimmerBus = ctx.createGain(); this.shimmerBus.gain.value = 0;
    this.shimmerBus.connect(this.reverb);

    this.nextChord = ctx.currentTime + 0.05;
    this.chordIndex = 0;
    this.nextBeat = ctx.currentTime + 0.2;
    this.beat = 0;
    this.nextRiser = ctx.currentTime + 26;
    this.scheduler = setInterval(() => this.schedule(), 90);
  }

  playChord(notes, when) {
    const ctx = this.ctx;
    const dur = CHORD_SEC + 4.5;
    notes.forEach((n, i) => {
      const f = midi(n);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(0.055, when + 3.2);
      g.gain.setValueAtTime(0.055, when + CHORD_SEC);
      g.gain.linearRampToValueAtTime(0.0001, when + dur);
      const pan = ctx.createStereoPanner();
      pan.pan.value = (i / (notes.length - 1)) * 1.2 - 0.6;
      g.connect(pan).connect(this.padBus);
      [-7, 7].forEach((cents) => {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = cents + (Math.random() - 0.5) * 4;
        const vib = ctx.createOscillator(); vib.frequency.value = 4.6 + Math.random();
        const va = ctx.createGain(); va.gain.value = 3;
        vib.connect(va).connect(o.detune);
        o.connect(g);
        o.start(when); o.stop(when + dur + 0.1);
        vib.start(when); vib.stop(when + dur + 0.1);
      });
      const sub = ctx.createOscillator();
      sub.type = 'triangle'; sub.frequency.value = f / 2;
      const sg = ctx.createGain(); sg.gain.value = 0.5;
      sub.connect(sg).connect(g);
      sub.start(when); sub.stop(when + dur + 0.1);
    });
    // drone acompanha a fundamental
    const root = midi(notes[0] - 12);
    this.drone.frequency.setTargetAtTime(root / 2 > 30 ? root / 2 : root, when, 1.2);
    this.drone2.frequency.setTargetAtTime(root * 1.001, when, 1.2);

    // camada aguda (cordas) a partir da construção
    const shimmer = this.ctx.createOscillator();
    shimmer.type = 'sine';
    shimmer.frequency.value = midi(notes[3] + 12);
    const sh = ctx.createGain();
    sh.gain.setValueAtTime(0.0001, when);
    sh.gain.linearRampToValueAtTime(0.05, when + 4);
    sh.gain.linearRampToValueAtTime(0.0001, when + dur);
    shimmer.connect(sh).connect(this.shimmerBus);
    shimmer.start(when); shimmer.stop(when + dur + 0.1);
  }

  pluck(f, when, vel = 1) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.09 * vel, when + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.55);
    const g2 = ctx.createGain(); g2.gain.value = 0.25;
    o.connect(g); o2.connect(g2).connect(g);
    g.connect(this.arpBus);
    o.start(when); o2.start(when); o.stop(when + 0.6); o2.stop(when + 0.6);
  }

  kick(when) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(120, when);
    o.frequency.exponentialRampToValueAtTime(38, when + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.5, when + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.6);
    o.connect(g).connect(this.pulseBus);
    o.start(when); o.stop(when + 0.65);
    // ducking dos pads
    this.padBus.gain.setTargetAtTime(0.62, when, 0.01);
    this.padBus.gain.setTargetAtTime(0.9, when + 0.08, 0.18);
  }

  tick(when, accent) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.white;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(accent ? 0.035 : 0.018, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
    s.connect(f).connect(g).connect(this.pulseBus);
    s.start(when, Math.random()); s.stop(when + 0.06);
  }

  riser(when, dur = 6) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.pink; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.2;
    f.frequency.setValueAtTime(180, when);
    f.frequency.exponentialRampToValueAtTime(4200, when + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.16, when + dur * 0.95);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.25);
    s.connect(f).connect(g);
    g.connect(this.reverb); g.connect(this.score);
    s.start(when); s.stop(when + dur + 0.3);
  }

  schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const ahead = ctx.currentTime + 0.25;
    const el = ctx.currentTime - this.t0;
    // construção: camadas entram com o tempo e com a profundidade da jornada
    const I = this.state.intensity;
    const arpLvl = el > 12 ? Math.min(1, (el - 12) / 10) * (0.55 + 0.45 * I) : 0;
    const pulseLvl = el > 26 ? Math.min(1, (el - 26) / 8) * (0.45 + 0.55 * I) : I * 0.6;
    const shimLvl = el > 36 ? Math.min(1, (el - 36) / 12) : 0;
    // respiro: a cada 64 s o pulso some por 8 s
    const breathe = el > 40 && (el % 64) > 56 ? 0.15 : 1;
    this.arpBus.gain.setTargetAtTime(arpLvl * 0.9, ctx.currentTime, 0.6);
    this.pulseBus.gain.setTargetAtTime(pulseLvl * breathe * 0.8, ctx.currentTime, 0.5);
    this.shimmerBus.gain.setTargetAtTime(shimLvl * 0.9, ctx.currentTime, 1);
    this.padFilter.frequency.setTargetAtTime(800 + I * 900, ctx.currentTime, 1.5);

    while (this.nextChord < ahead) {
      this.playChord(CHORDS[this.chordIndex % CHORDS.length], this.nextChord);
      this.chordIndex++;
      this.nextChord += CHORD_SEC;
    }
    const spb = 60 / BPM;
    while (this.nextBeat < ahead) {
      const chord = CHORDS[(this.chordIndex - 1 + CHORDS.length) % CHORDS.length];
      const pattern = [0, 2, 1, 3, 2, 1, 3, 2];
      const step = this.beat % 8;
      const note = chord[pattern[step]] + 12;
      this.pluck(midi(note), this.nextBeat, step % 4 === 0 ? 1 : 0.7);
      if (this.beat % 2 === 0) this.kick(this.nextBeat);
      this.tick(this.nextBeat + spb / 4, false);
      if (this.beat % 2 === 1) this.tick(this.nextBeat, true);
      this.beat++;
      this.nextBeat += spb / 2;
    }
    if (this.nextRiser < ahead) {
      this.riser(this.nextRiser, 6);
      this.nextRiser += CHORD_SEC * 4;
    }
  }

  /* ================= B. motor ================= */
  buildEngine() {
    const ctx = this.ctx;
    this.engine = ctx.createGain();
    this.engine.gain.value = 0.36;
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(x * 2.2); }
    shaper.curve = curve;
    const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 95; body.gain.value = 7; body.Q.value = 1.1;
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 520; tone.Q.value = 0.6;
    this.engineMix = ctx.createGain(); this.engineMix.gain.value = 0.5;
    this.engineMix.connect(shaper).connect(body).connect(tone).connect(this.engine).connect(this.master);

    const f = this.firing();
    this.eSaw = ctx.createOscillator(); this.eSaw.type = 'sawtooth'; this.eSaw.frequency.value = f;
    const sawLp = ctx.createBiquadFilter(); sawLp.type = 'lowpass'; sawLp.frequency.value = 240;
    const sawG = ctx.createGain(); sawG.gain.value = 0.55;
    this.eSaw.connect(sawLp).connect(sawG).connect(this.engineMix);

    this.eHalf = ctx.createOscillator(); this.eHalf.type = 'square'; this.eHalf.frequency.value = f / 2;
    const halfLp = ctx.createBiquadFilter(); halfLp.type = 'lowpass'; halfLp.frequency.value = 160;
    const halfG = ctx.createGain(); halfG.gain.value = 0.22;
    this.eHalf.connect(halfLp).connect(halfG).connect(this.engineMix);

    this.eSub = ctx.createOscillator(); this.eSub.type = 'sine'; this.eSub.frequency.value = f;
    const subG = ctx.createGain(); subG.gain.value = 0.5;
    this.eSub.connect(subG).connect(this.engineMix);

    // ruído de combustão modulado na frequência de queima
    const cn = this.noise(this.white);
    const cbp = ctx.createBiquadFilter(); cbp.type = 'bandpass'; cbp.frequency.value = 650; cbp.Q.value = 0.9;
    const cam = ctx.createGain(); cam.gain.value = 0.0;
    this.eAM = ctx.createOscillator(); this.eAM.type = 'sine'; this.eAM.frequency.value = f;
    const amDepth = ctx.createGain(); amDepth.gain.value = 0.14;
    this.eAM.connect(amDepth).connect(cam.gain);
    cn.connect(cbp).connect(cam).connect(this.engineMix);

    // ruído mecânico (válvulas/injeção), bem baixo
    const mn = this.noise(this.white);
    const mbp = ctx.createBiquadFilter(); mbp.type = 'bandpass'; mbp.frequency.value = 2600; mbp.Q.value = 2.5;
    const mam = ctx.createGain(); mam.gain.value = 0;
    this.eTick = ctx.createOscillator(); this.eTick.type = 'square'; this.eTick.frequency.value = f;
    const tickDepth = ctx.createGain(); tickDepth.gain.value = 0.02;
    this.eTick.connect(tickDepth).connect(mam.gain);
    const mg = ctx.createGain(); mg.gain.value = 1;
    mn.connect(mbp).connect(mam).connect(mg).connect(this.engine);

    [this.eSaw, this.eHalf, this.eSub, this.eAM, this.eTick].forEach((o) => o.start());
  }

  firing() { return (this.state.rpm / 60) * 3; }

  /* ================= C. estrada e vento ================= */
  buildRoad() {
    const ctx = this.ctx;
    this.road = ctx.createGain();
    this.road.gain.value = 0.3;
    this.road.connect(this.master);

    const rumble = this.noise(this.brown);
    const rlp = ctx.createBiquadFilter(); rlp.type = 'lowpass'; rlp.frequency.value = 420;
    const rg = ctx.createGain(); rg.gain.value = 0.55;
    rumble.connect(rlp).connect(rg).connect(this.road);

    const roar = this.noise(this.pink);
    const rbp = ctx.createBiquadFilter(); rbp.type = 'bandpass'; rbp.frequency.value = 950; rbp.Q.value = 0.7;
    this.roarG = ctx.createGain(); this.roarG.gain.value = 0.16;
    roar.connect(rbp).connect(this.roarG).connect(this.road);

    // vento: banda que passeia e rajadas lentas, com panorâmica
    const wind = this.noise(this.pink);
    this.windBp = ctx.createBiquadFilter(); this.windBp.type = 'bandpass'; this.windBp.frequency.value = 500; this.windBp.Q.value = 0.6;
    const wg = ctx.createGain(); wg.gain.value = 0.1;
    const wlfo = ctx.createOscillator(); wlfo.frequency.value = 0.07;
    const wlfoA = ctx.createGain(); wlfoA.gain.value = 260;
    wlfo.connect(wlfoA).connect(this.windBp.frequency);
    const glfo = ctx.createOscillator(); glfo.frequency.value = 0.11;
    const glfoA = ctx.createGain(); glfoA.gain.value = 0.06;
    glfo.connect(glfoA).connect(wg.gain);
    const pan = ctx.createStereoPanner();
    const plfo = ctx.createOscillator(); plfo.frequency.value = 0.05;
    const plfoA = ctx.createGain(); plfoA.gain.value = 0.6;
    plfo.connect(plfoA).connect(pan.pan);
    wind.connect(this.windBp).connect(wg).connect(pan).connect(this.road);
    [wlfo, glfo, plfo].forEach((o) => o.start());
  }

  /** "Tum" das juntas do pavimento, sincronizado com a suspensão visual. */
  bump(axleIndex) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const when = ctx.currentTime + 0.005;
    const trailer = axleIndex >= 3;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(trailer ? 70 : 58, when);
    o.frequency.exponentialRampToValueAtTime(32, when + 0.12);
    const g = ctx.createGain();
    const lvl = (trailer ? 0.16 : 0.24) * this.state.closeness;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(Math.max(lvl, 0.001), when + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.2);
    const s = ctx.createBufferSource(); s.buffer = this.brown;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(lvl * 0.8, when);
    ng.gain.exponentialRampToValueAtTime(0.0001, when + 0.09);
    o.connect(g).connect(this.road);
    s.connect(lp).connect(ng).connect(this.road);
    o.start(when); o.stop(when + 0.22);
    s.start(when, Math.random() * 2); s.stop(when + 0.1);
  }

  /** Atualizado a cada quadro com o estado da cena. */
  update(s) {
    Object.assign(this.state, s);
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const f = this.firing();
    [this.eSaw, this.eSub, this.eAM, this.eTick].forEach((o) => o.frequency.setTargetAtTime(f, now, 0.08));
    this.eHalf.frequency.setTargetAtTime(f / 2, now, 0.08);
    const near = this.state.closeness * this.state.inScene;
    this.engine.gain.setTargetAtTime(0.12 + 0.3 * near, now, 0.4);
    this.road.gain.setTargetAtTime(0.08 + 0.26 * near, now, 0.4);
    this.roarG.gain.setTargetAtTime(0.1 + (this.state.speed / 25) * 0.1, now, 0.5);
    this.score.gain.setTargetAtTime(0.42 + 0.22 * this.state.inScene, now, 0.8);
  }

  async setEnabled(on) {
    if (on) this.init();
    if (!this.ctx) return false;
    this.enabled = on;
    const now = this.ctx.currentTime;
    if (on) {
      if (this.ctx.state !== 'running') await this.ctx.resume();
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(this.master.gain.value, now);
      this.master.gain.linearRampToValueAtTime(0.9, now + 2.5);
    } else {
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(this.master.gain.value, now);
      this.master.gain.linearRampToValueAtTime(0, now + 1.1);
      clearTimeout(this.suspendTimer);
      this.suspendTimer = setTimeout(() => { if (!this.enabled) this.ctx.suspend(); }, 1300);
    }
    return true;
  }

  /** Nível 0..1 por banda para o ícone de ondas. */
  levels(n = 5) {
    if (!this.analyser || !this.enabled) return null;
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(data);
    const out = [];
    const bands = [2, 5, 10, 18, 32, 56];
    for (let i = 0; i < n; i++) {
      let s = 0, c = 0;
      for (let k = bands[i]; k < bands[i + 1]; k++) { s += data[k]; c++; }
      out.push(c ? s / c / 255 : 0);
    }
    return out;
  }

  onVisibility(hidden) {
    if (!this.ctx) return;
    if (hidden) this.ctx.suspend();
    else if (this.enabled) this.ctx.resume();
  }
}
