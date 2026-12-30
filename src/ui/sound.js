/** 音は全部ここで作る(素材ファイルなし)。お囃子は、自分で書いた短い節を、所と残り時間に合わせて鳴らす。 */
const YO = [0, 2, 5, 7, 9]; // 陽音階
const note = (root, n) => root * 2 ** ((YO[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12);
/** 節: 16分音符ごとの音の番号(. は休み)。a 主旋律、b 合いの手、t 太鼓(o 大 x 小)。 */
const TUNES = {
  p: { bpm: 84, root: 293.7, a: '4...3.2.1...0...2...3.4.5...3...', b: '0...2...0...2...1...3...1...3...', t: 'o.....x.o...x...' },
  t: { bpm: 104, root: 329.6, a: '0.2.3.2.4...3.2.5.4.3.2.1.2.0...', b: '0..2..0.1..3..1.0..2..0.1..3..0.', t: 'o...x...o.x.x...' },
  k1: { bpm: 122, root: 293.7, a: '5.4.5.7.5...3...4.3.4.5.2.......', b: '0.2.0.2.1.3.1.3.0.2.0.2.1.3.0...', t: 'o..xo.x.o..xo.xx' },
  k2: { bpm: 126, root: 261.6, a: '3.3.5...6.5.3...2.2.3.5.3.2.0...', b: '0..0..2.3..3..2.1..1..3.0..0..2.', t: 'o.x.oox.o.x.o.xx' },
  k3: { bpm: 132, root: 311.1, a: '7.5.4.5.7...8...7.5.4.2.4.......', b: '0.3.2.3.0.3.2.3.1.4.3.4.1.4.3.4.', t: 'oxx.oxx.oxx.oxox' },
  f: { bpm: 116, root: 293.7, a: '0...2.3.5...4.3.7...5.4.3.2.0...', b: '0.0.3.3.2.2.3.3.0.0.3.3.1.1.2.2.', t: 'o.xxo.xxo.xxooxx' },
};
export class Sound {
  constructor(on = true) { this.on = on; this.ctx = null; this.tune = null; this.step = 0; this.next = 0; this.fast = 1; }
  /** ブラウザは、触ったあとでないと音を出せない。触ったときに呼ぶ。 */
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; } const A = window.AudioContext ?? window.webkitAudioContext; if (!A) return; const c = (this.ctx = new A()), n = c.sampleRate, b = (this.noise = c.createBuffer(1, n, n)), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.out = c.createGain(); this.out.gain.value = this.on ? 0.6 : 0; const k = c.createDynamicsCompressor(); this.out.connect(k).connect(c.destination); this.band = c.createGain(); this.band.gain.value = 0.34; this.band.connect(this.out); this.next = c.currentTime + 0.1; this.timer = setInterval(() => this.play(), 60);
  }
  toggle(on = !this.on) { this.on = on; if (this.ctx) this.out.gain.setTargetAtTime(on ? 0.6 : 0, this.ctx.currentTime, 0.05); return on; }
  music(id) { if (this.tune === id) return; this.tune = id; this.step = 0; this.fast = 1; if (this.ctx) this.next = this.ctx.currentTime + 0.15; }
  play() {
    const c = this.ctx, m = TUNES[this.tune]; if (!c || !m || !this.on) { if (c) this.next = Math.max(this.next, c.currentTime + 0.1); return; } if (this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.05; const d = 15 / (m.bpm * this.fast);
    while (this.next < c.currentTime + 0.18) { const i = this.step++, t = this.next, bar = Math.floor(i / 32) % 4, a = m.a[i % 32], b = m.b[i % 32], q = m.t[i % 16]; if (a !== '.' && bar !== 3) this.flute(note(m.root * 2, Number(a) + (bar === 2 ? 2 : 0)), t, d * 2.2, 0.10); if (b !== '.') this.pluck(note(m.root / 2, Number(b) + (bar === 3 ? 5 : 0)), t, 0.26); if (q === 'o') this.drum(t, 92, 0.5); if (q === 'x') this.tick(t, 0.09); this.next += d; }
  }
  env(at, len, vol, to = this.out, atk = 0.006) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + atk); g.gain.exponentialRampToValueAtTime(0.0004, at + len); g.connect(to); return g; }
  osc(type, f0, f1, at, len, g) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + len); o.connect(g); o.start(at); o.stop(at + len + 0.03); return o; }
  hiss(f, q, at, len, vol, type = 'bandpass', to = this.out) { const c = this.ctx, s = c.createBufferSource(), k = c.createBiquadFilter(); s.buffer = this.noise; k.type = type; k.frequency.value = f; k.Q.value = q; s.connect(k).connect(this.env(at, len, vol, to, 0.003)); s.start(at, Math.random() * 0.5, len + 0.02); }
  flute(f, t, len, v) { const o = this.osc('sine', f, f, t, len, this.env(t, len, v, this.band, 0.03)); const l = this.ctx.createOscillator(), g = this.ctx.createGain(); l.frequency.value = 5.5; g.gain.value = f * 0.008; l.connect(g).connect(o.frequency); l.start(t); l.stop(t + len); this.osc('triangle', f * 2, f * 2, t, len * 0.6, this.env(t, len * 0.6, v * 0.2, this.band, 0.02)); }
  pluck(f, t, v) { this.osc('triangle', f, f * 0.995, t, 0.34, this.env(t, 0.34, v, this.band, 0.002)); this.osc('sawtooth', f * 2, f * 2, t, 0.09, this.env(t, 0.09, v * 0.16, this.band, 0.002)); }
  drum(t, f, v, to = this.band) { this.osc('sine', f * 1.6, f * 0.7, t, 0.3, this.env(t, 0.3, v, to, 0.002)); this.hiss(300, 0.7, t, 0.06, v * 0.3, 'lowpass', to); }
  tick(t, v) { this.osc('square', 1900, 1500, t, 0.03, this.env(t, 0.03, v * 0.5, this.band, 0.001)); }
  /** 効果音。 */
  hit(k, o = {}) {
    if (!this.ctx || !this.on) return; const t = this.ctx.currentTime, v = o.v ?? 1, tone = (f0, f1, at, len, vol, type = 'sine') => this.osc(type, f0, f1, t + at, len, this.env(t + at, len, vol * v));
    const F = {
      pick: () => tone(420, 720, 0, 0.09, 0.2, 'triangle'), put: () => { this.hiss(700, 1, t, 0.05, 0.3 * v); tone(260, 170, 0, 0.08, 0.26, 'triangle'); }, add: () => { tone(240, 480, 0, 0.12, 0.22); this.hiss(500, 0.8, t, 0.16, 0.2 * v, 'lowpass'); }, chop: () => { this.hiss(2300, 1.4, t, 0.035, 0.34 * v); tone(210, 130, 0, 0.05, 0.3, 'triangle'); }, cut: () => [880, 1175].forEach((f, i) => tone(f, f, i * 0.06, 0.12, 0.13, 'triangle')), wash: () => this.hiss(1500 + Math.random() * 900, 2, t, 0.12, 0.14 * v), washed: () => tone(1320, 1760, 0, 0.12, 0.12),
      toss: () => { this.hiss(900, 1.2, t, 0.18, 0.2 * v); tone(330, 760, 0, 0.18, 0.12); }, catch: () => [620, 930].forEach((f, i) => tone(f, f, i * 0.05, 0.1, 0.2, 'triangle')), drop: () => tone(180, 90, 0, 0.1, 0.24, 'triangle'), splash: () => { this.hiss(800, 0.6, t, 0.4, 0.4 * v, 'lowpass'); tone(700, 160, 0, 0.3, 0.14); }, pour: () => { this.hiss(620, 1.4, t, 0.3, 0.2 * v); tone(300, 620, 0, 0.28, 0.12); }, trash: () => this.hiss(420, 0.7, t, 0.22, 0.32 * v, 'lowpass'), dash: () => this.hiss(1100, 0.8, t, 0.2, 0.2 * v),
      order: () => [784, 1047].forEach((f, i) => tone(f, f, i * 0.09, 0.3, 0.1)), serve: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, i * 0.055, 0.42, 0.14, 'triangle')); this.drum(t, 110, 0.4 * v, this.out); }, miss: () => [330, 262].forEach((f, i) => tone(f, f * 0.97, i * 0.14, 0.3, 0.18, 'sawtooth')), no: () => tone(170, 140, 0, 0.1, 0.2, 'square'), warn: () => [990, 990].forEach((f, i) => tone(f, f, i * 0.1, 0.07, 0.12, 'square')), done: () => [659, 988].forEach((f, i) => tone(f, f, i * 0.08, 0.28, 0.14)), burnt: () => { this.hiss(300, 0.6, t, 0.6, 0.4 * v, 'lowpass'); tone(220, 90, 0, 0.5, 0.16, 'sawtooth'); },
      count: () => this.drum(t, 150, 0.7, this.out), start: () => { this.drum(t, 100, 0.9, this.out); [523, 784, 1047].forEach((f) => tone(f, f, 0, 0.6, 0.12, 'triangle')); }, turn: () => { this.hiss(500, 0.6, t, 0.7, 0.3, 'lowpass'); tone(196, 392, 0, 0.5, 0.12, 'triangle'); }, soon: () => [440, 440, 440].forEach((f, i) => tone(f, f, i * 0.16, 0.08, 0.14, 'square')), end: () => { for (let i = 0; i < 6; i++) this.drum(t + i * (0.16 - i * 0.015), 95, 0.6, this.out); }, win: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, f, i * 0.12, 0.5, 0.16, 'triangle')), lose: () => [392, 349, 311, 262].forEach((f, i) => tone(f, f, i * 0.2, 0.4, 0.14, 'triangle')),
      pump: () => { this.hiss(380, 0.8, t, 0.24, 0.5 * v, 'lowpass'); tone(110, 200, 0, 0.18, 0.3, 'triangle'); }, puff: () => this.hiss(300, 0.8, t, 0.12, 0.25 * v, 'lowpass'), spill: () => { this.hiss(1600, 0.4, t, 0.8, 0.4); tone(500, 120, 0, 0.5, 0.16, 'sawtooth'); }, gift: () => [784, 988, 1319].forEach((f, i) => tone(f, f, i * 0.05, 0.3, 0.12)), beat: () => this.drum(t, 80, 0.7, this.out), press: () => tone(660, 880, 0, 0.12, 0.2, 'triangle'), heave: () => { this.drum(t, 70, 1, this.out); [392, 523, 659, 784].forEach((f) => tone(f, f, 0, 0.7, 0.13, 'triangle')); },
    }; F[k]?.();
  }
}
