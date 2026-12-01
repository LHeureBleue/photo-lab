/*
 * ビートを鳴らす部分（Web Audio だけで音をつくる。音源ファイルは使わない）
 * 音色は Lo-fi ヒップホップ寄り：808 のキック、スネア＋クラップ、ローズ風の鍵盤、テープの揺れ、レコードのノイズ
 * ------------------------------------------------------------
 * - BeatPlayer：パターンをくり返し再生する。currentStep() で今どの列を鳴らしているかがわかる
 * - renderWav()：パターンを WAV に書き出す（OfflineAudioContext で、リアルタイムより速く作る）
 * 楽器の音づくりは下の INSTR にまとめてある。
 */

export const TRACK_KEYS = ["kick", "snare", "hat", "open", "bass", "lead", "chord"];

const AC = window.AudioContext || window.webkitAudioContext;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

/* ---------- ミキサー ----------
 * ドラム ─────────────────────────┐
 * 楽器（キックで少し沈む）→ テープの揺れ ─┼→ 歪み → こもり（ローパス）→ コンプ → 出力
 * リバーブ / ディレイ ─────────────────┘        レコードのノイズ ──┘
 */
function buildBus(ctx) {
  const out = ctx.createGain();
  out.gain.value = 0.85;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 3.5;
  comp.attack.value = 0.006;
  comp.release.value = 0.2;
  // 実際に出ている音を見るための分析器（波形・周波数。beat-rings.js の表示に使う）
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.75;
  out.connect(comp).connect(analyser).connect(ctx.destination);

  // こもり：Lo-fi らしく高音を削る（写真の明るさで変わる）
  const tone = ctx.createBiquadFilter();
  tone.type = "lowpass"; tone.frequency.value = 7000; tone.Q.value = 0.3;
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass"; hp.frequency.value = 28;
  // 歪み：テープに録ったようなやわらかい飽和
  const sat = ctx.createWaveShaper();
  sat.curve = satCurve(1.6);
  sat.oversample = "2x";
  sat.connect(tone).connect(hp).connect(out);

  const drums = ctx.createGain();
  drums.gain.value = 0.9;
  drums.connect(sat);

  // テープの揺れ：ごく短いディレイの長さをゆっくり（wow）と速く（flutter）揺らす → 音程がわずかに揺れる
  const tape = ctx.createDelay(0.1);
  tape.delayTime.value = 0.015;
  const wow = ctx.createOscillator(); wow.frequency.value = 0.55;
  const wowG = ctx.createGain(); wowG.gain.value = 0.0015;
  const flut = ctx.createOscillator(); flut.frequency.value = 6.3;
  const flutG = ctx.createGain(); flutG.gain.value = 0.00015;
  wow.connect(wowG).connect(tape.delayTime);
  flut.connect(flutG).connect(tape.delayTime);
  wow.start(); flut.start();
  tape.connect(sat);

  // 楽器：キックが鳴るたびに少し音量が沈む（ポンプ感）
  const music = ctx.createGain();
  music.connect(tape);
  // 鍵盤：ゆるいトレモロ
  const keys = ctx.createGain();
  keys.gain.value = 0.9;
  const trem = ctx.createOscillator(); trem.frequency.value = 4.2;
  const tremG = ctx.createGain(); tremG.gain.value = 0.1;
  trem.connect(tremG).connect(keys.gain);
  trem.start();
  keys.connect(music);

  // リバーブ
  const rev = ctx.createConvolver();
  rev.buffer = impulse(ctx, 2.4);
  const revOut = ctx.createGain();
  revOut.gain.value = 0.32;
  rev.connect(revOut).connect(tape);

  // ディレイ（付点8分。テンポに合わせて setTempo で変える）
  const delay = ctx.createDelay(2);
  const fb = ctx.createGain();
  fb.gain.value = 0.3;
  const dtone = ctx.createBiquadFilter();
  dtone.type = "lowpass"; dtone.frequency.value = 1800;
  delay.connect(dtone).connect(fb).connect(delay);
  const delOut = ctx.createGain();
  delOut.gain.value = 0.4;
  dtone.connect(delOut).connect(tape);

  // レコードのノイズ（パチパチ＋サー）。ずっと回しておき、量は setFx で決める
  const crackle = ctx.createBufferSource();
  crackle.buffer = crackleBuffer(ctx);
  crackle.loop = true;
  const crackHp = ctx.createBiquadFilter();
  crackHp.type = "highpass"; crackHp.frequency.value = 700;
  const crackG = ctx.createGain();
  crackG.gain.value = 0;
  crackle.connect(crackHp).connect(crackG).connect(tone);
  crackle.start();

  return {
    ctx, out, drums, music, keys, rev, delay, analyser, noise: noiseBuffer(ctx),
    setTempo(bpm, t = ctx.currentTime) { delay.delayTime.setTargetAtTime((60 / bpm) * 0.75, t, 0.02); },
    /** Lo-fi の質感（パターンの fx）。t の時刻から替える */
    setFx(fx, t = ctx.currentTime) {
      if (!fx) return;
      crackG.gain.setTargetAtTime(0.05 * fx.crackle, t, 0.2);
      wowG.gain.setTargetAtTime(0.0035 * fx.wobble, t, 0.2);
      flutG.gain.setTargetAtTime(0.0003 * fx.wobble, t, 0.2);
      tone.frequency.setTargetAtTime(fx.tone, t, 0.2);
    },
    /** キックに合わせて楽器を少し沈める */
    duck(t, v) {
      music.gain.setTargetAtTime(1 - 0.4 * v, t, 0.005);
      music.gain.setTargetAtTime(1, t + 0.05, 0.12);
    },
  };
}

function satCurve(k) {
  const n = 2048, c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(k * x) / Math.tanh(k);
  }
  return c;
}

function noiseBuffer(ctx) {
  const len = ctx.sampleRate * 2;
  const b = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function crackleBuffer(ctx) {
  const len = ctx.sampleRate * 5;
  const b = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = b.getChannelData(0);
  let pop = 0;
  for (let i = 0; i < len; i++) {
    if (Math.random() < 0.00035) pop = (Math.random() * 0.8 + 0.2) * (Math.random() < 0.5 ? -1 : 1);
    d[i] = (Math.random() * 2 - 1) * 0.06 + pop;
    pop *= 0.55;
  }
  return b;
}

function impulse(ctx, sec) {
  const len = Math.floor(ctx.sampleRate * sec);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return b;
}

function env(g, t, peak, attack, decayTo, end) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, decayTo), end);
}

function send(bus, node, target, amount) {
  const g = bus.ctx.createGain();
  g.gain.value = amount;
  node.connect(g).connect(target);
}

function noiseHit(bus, t, { type = "bandpass", freq = 1000, Q = 1, peak, decay, dest = bus.drums }) {
  const { ctx } = bus;
  const n = ctx.createBufferSource();
  n.buffer = bus.noise;
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = Q;
  const g = ctx.createGain();
  env(g, t, peak, 0.001, 0.0001, t + decay);
  n.connect(f).connect(g).connect(dest);
  n.start(t, Math.random() * 1.5); n.stop(t + decay + 0.02);
  return g;
}

/* ---------- 楽器（808 のドラム、ローズ風の鍵盤、丸いベース） ---------- */
const INSTR = {
  // 808 のキック：低いサインの音程を一瞬で落とし、長く伸ばす。曲のキーに合わせて音程を決める
  kick(bus, t, v, rootPc = 0) {
    const { ctx } = bus;
    const f0 = mtof(28 + ((rootPc - 4 + 12) % 12)); // E1〜D#2 くらい
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(f0 * 3.2, t);
    o.frequency.exponentialRampToValueAtTime(f0, t + 0.06);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v * 0.72, t + 0.002);
    g.gain.setTargetAtTime(v * 0.36, t + 0.02, 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
    o.connect(g).connect(bus.drums);
    o.start(t); o.stop(t + 0.9);
    noiseHit(bus, t, { type: "highpass", freq: 2500, peak: v * 0.12, decay: 0.012 }); // 頭のアタック
    bus.duck(t, v);
  },
  // スネア＋クラップ。弱い音（ゴースト）はスネアの胴鳴りだけ
  snare(bus, t, v) {
    const { ctx } = bus;
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.setValueAtTime(210, t);
    o.frequency.exponentialRampToValueAtTime(170, t + 0.08);
    const g = ctx.createGain();
    env(g, t, v * 0.4, 0.002, 0.0001, t + 0.1);
    o.connect(g).connect(bus.drums);
    o.start(t); o.stop(t + 0.12);
    const body = noiseHit(bus, t, { freq: 1800, Q: 0.7, peak: v * 0.5, decay: v < 0.5 ? 0.08 : 0.17 });
    if (v >= 0.5) {
      // クラップ：ほぼ同時の3回の破裂音と、短い残り
      for (const d of [0, 0.011, 0.023]) noiseHit(bus, t + d, { freq: 1150, Q: 1.4, peak: v * 0.35, decay: 0.022 });
      const tail = noiseHit(bus, t + 0.03, { freq: 1300, Q: 0.9, peak: v * 0.28, decay: 0.18 });
      send(bus, tail, bus.rev, 0.35);
    }
    send(bus, body, bus.rev, 0.2);
  },
  // ハイハット：やわらかめ。強さを少しずつばらつかせて人が叩いた感じに
  hat(bus, t, v, open = false) {
    const h = v * (0.85 + Math.random() * 0.3);
    const g = noiseHit(bus, t, { type: "highpass", freq: 6800, Q: 0.5, peak: h * 0.34, decay: open ? 0.3 : 0.03 + h * 0.025 });
    if (open) send(bus, g, bus.rev, 0.15);
  },
  // ベース：丸くて太い音（サイン＋少しの三角波を、こもらせる）
  bass(bus, t, midi, dur, v) {
    const { ctx } = bus;
    const f = mtof(midi);
    const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = "triangle"; o2.frequency.value = f;
    const m2 = ctx.createGain(); m2.gain.value = 0.35;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 650; lp.Q.value = 0.8;
    const g = ctx.createGain();
    const end = t + dur;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v * 0.24, t + 0.005);
    g.gain.exponentialRampToValueAtTime(v * 0.12, Math.max(t + 0.01, end));
    g.gain.exponentialRampToValueAtTime(0.0001, end + 0.07);
    o.connect(lp); o2.connect(m2).connect(lp);
    lp.connect(g).connect(bus.music);
    o.start(t); o2.start(t); o.stop(end + 0.1); o2.stop(end + 0.1);
  },
  // ローズ（エレピ）風：FM で鳴らす。弾いた瞬間は明るく、すぐ丸くなる
  rhodes(bus, t, midi, dur, v, bright = 1, dest = bus.keys) {
    const { ctx } = bus;
    const f = mtof(midi);
    const car = ctx.createOscillator(); car.frequency.value = f;
    car.detune.value = (Math.random() - 0.5) * 8;   // ほんの少し音程をずらす（古い楽器っぽく）
    const mod = ctx.createOscillator(); mod.frequency.value = f;
    const idx = ctx.createGain();
    idx.gain.setValueAtTime(f * (0.8 + 1.6 * v) * bright, t);
    idx.gain.exponentialRampToValueAtTime(f * 0.12, t + 0.45);
    mod.connect(idx).connect(car.frequency);
    // 鈴のようなアタック（2倍の高さの短い音）
    const bell = ctx.createOscillator(); bell.frequency.value = f * 2;
    const bg = ctx.createGain();
    env(bg, t, v * 0.035 * bright, 0.002, 0.0001, t + 0.3);
    bell.connect(bg);
    const g = ctx.createGain();
    const end = t + dur;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v * 0.17, t + 0.004);
    g.gain.exponentialRampToValueAtTime(v * 0.07, Math.max(t + 0.01, Math.min(end, t + 1.2)));
    g.gain.setValueAtTime(v * 0.07, Math.max(t + 0.011, end));
    g.gain.exponentialRampToValueAtTime(0.0001, end + 0.35);
    car.connect(g); bg.connect(g);
    g.connect(dest);
    for (const o of [car, mod, bell]) { o.start(t); o.stop(end + 0.4); }
    return g;
  },
  lead(bus, t, midi, dur, v) {
    const g = INSTR.rhodes(bus, t, midi, Math.max(dur, 0.18), v * 0.95, 1.3);
    send(bus, g, bus.delay, 0.3);
    send(bus, g, bus.rev, 0.18);
  },
  // コード：下から少しずつずらして弾く（指で押さえた感じ）
  chord(bus, t, notes, dur, v) {
    notes.forEach((m, i) => {
      const g = INSTR.rhodes(bus, t + i * 0.012 + Math.random() * 0.006, m, dur, v * 0.62, 0.8);
      send(bus, g, bus.rev, 0.25);
    });
  },
};

/** パターンの step 列目を、時刻 t に鳴らす予約をする */
function scheduleStep(bus, p, step, t, sd, mute = {}) {
  const T = p.tracks;
  const on = (k) => !mute[k];
  if (on("kick") && T.kick[step]) INSTR.kick(bus, t, T.kick[step], p.root);
  if (on("snare") && T.snare[step]) INSTR.snare(bus, t, T.snare[step]);
  if (on("hat") && T.hat[step]) INSTR.hat(bus, t, T.hat[step]);
  if (on("open") && T.open[step]) INSTR.hat(bus, t, T.open[step], true);
  if (on("bass") && T.bass[step]) { const n = T.bass[step]; INSTR.bass(bus, t, n.midi, n.len * sd * 0.92, n.vel); }
  if (on("lead") && T.lead[step]) { const n = T.lead[step]; INSTR.lead(bus, t, n.midi, n.len * sd * 0.9, n.vel); }
  if (on("chord") && T.chord[step]) { const c = T.chord[step]; INSTR.chord(bus, t, c.notes, c.len * sd * 0.95, c.vel); }
}

const swingOffset = (p, step, sd) => (step % 2 ? p.swing * sd * 0.5 : 0);

/* ---------- 再生 ---------- */
export class BeatPlayer {
  constructor() {
    this.ctx = null;
    this.bus = null;
    this.pattern = null;
    this.pending = null; // 次の小節の頭で切り替えるパターン
    this.mute = {};
    this.playing = false;
    this.queue = []; // { step, time, p, sd }：鳴らす予約をした列（画面の表示に使う）
  }

  /** パターンを替える。atBar：再生中なら次の小節の頭まで待って替える（リズムが途切れない） */
  setPattern(p, { atBar = false } = {}) {
    if (atBar && this.playing) { this.pending = p; return; }
    this.pattern = p;
    this.pending = null;
    if (this.bus) { this.bus.setTempo(p.bpm); this.bus.setFx(p.fx); }
  }

  async start() {
    if (this.pending) { this.pattern = this.pending; this.pending = null; }
    if (!this.pattern) return;
    if (!this.ctx) {
      this.ctx = new AC();
      this.bus = buildBus(this.ctx);
    }
    await this.ctx.resume();
    const now = this.ctx.currentTime;
    this.bus.setTempo(this.pattern.bpm, now);
    this.bus.setFx(this.pattern.fx, now);
    this.bus.out.gain.cancelScheduledValues(now);
    this.bus.out.gain.setValueAtTime(0.85, now);
    this.step = 0;
    this.nextTime = now + 0.06;
    this.queue = [];
    this.playing = true;
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 25);
    this.tick();
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    clearInterval(this.timer);
    this.queue = [];
    if (this.pending) { this.pattern = this.pending; this.pending = null; }
    // 予約済みの音はすぐ消す（出口の音量を絞る）
    const now = this.ctx.currentTime;
    this.bus.out.gain.cancelScheduledValues(now);
    this.bus.out.gain.setTargetAtTime(0, now, 0.02);
  }

  tick() {
    const ahead = this.ctx.currentTime + 0.12;
    while (this.nextTime < ahead) {
      if (this.pending && this.step % 16 === 0) {
        this.pattern = this.pending;
        this.pending = null;
        this.bus.setTempo(this.pattern.bpm, this.nextTime);
        this.bus.setFx(this.pattern.fx, this.nextTime);
      }
      const p = this.pattern;
      const sd = 60 / p.bpm / 4;
      const step = this.step % p.steps;
      const t = this.nextTime + swingOffset(p, step, sd);
      scheduleStep(this.bus, p, step, t, sd, this.mute);
      this.queue.push({ step, time: t, p, sd });
      this.nextTime += sd;
      this.step = step + 1;
    }
  }

  /** いま鳴っている列と、その列の中の進み具合 frac（0〜1）。鳴っていなければ null */
  position() {
    if (!this.playing || !this.ctx) return null;
    const now = this.ctx.currentTime;
    while (this.queue.length > 1 && this.queue[1].time <= now) this.queue.shift();
    const e = this.queue[0];
    if (!e || e.time > now) return null;
    return { step: e.step, p: e.p, frac: Math.min(1, (now - e.time) / e.sd) };
  }

  /** いま鳴っている列（鳴っていなければ -1） */
  currentStep() {
    const e = this.position();
    return e ? e.step : -1;
  }

  /** 出ている音の分析器（鳴らしたことがなければ null） */
  get analyser() { return this.bus ? this.bus.analyser : null; }

  /** 小さなクリック音（ジュークボックスの手応えなど） */
  click(v = 0.35) {
    if (!this.playing) return;
    INSTR.hat(this.bus, this.ctx.currentTime + 0.005, v);
  }
}

/* ---------- WAV に書き出す ---------- */
export async function renderWav(pattern, { loops = 4, mute = {}, sampleRate = 44100 } = {}) {
  const sd = 60 / pattern.bpm / 4;
  const dur = sd * pattern.steps * loops + 2.5; // 最後の残響のぶん少し長く
  const ctx = new OfflineAudioContext(2, Math.ceil(dur * sampleRate), sampleRate);
  const bus = buildBus(ctx);
  bus.setTempo(pattern.bpm, 0);
  bus.setFx(pattern.fx, 0);
  let t = 0.02;
  for (let l = 0; l < loops; l++) {
    for (let s = 0; s < pattern.steps; s++) {
      scheduleStep(bus, pattern, s, t + swingOffset(pattern, s, sd), sd, mute);
      t += sd;
    }
  }
  const buf = await ctx.startRendering();
  return encodeWav(buf);
}

function encodeWav(buf) {
  const ch = buf.numberOfChannels, len = buf.length, sr = buf.sampleRate;
  const data = new DataView(new ArrayBuffer(44 + len * ch * 2));
  const str = (o, s) => { for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); data.setUint32(4, 36 + len * ch * 2, true); str(8, "WAVE");
  str(12, "fmt "); data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, ch, true);
  data.setUint32(24, sr, true); data.setUint32(28, sr * ch * 2, true); data.setUint16(32, ch * 2, true); data.setUint16(34, 16, true);
  str(36, "data"); data.setUint32(40, len * ch * 2, true);
  const chans = [];
  for (let c = 0; c < ch; c++) chans.push(buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < ch; c++) {
      const v = Math.max(-1, Math.min(1, chans[c][i]));
      data.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([data], { type: "audio/wav" });
}
