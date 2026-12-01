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
  // ピアノ：下の PIANO（弦の振動を計算して作った音）を鳴らす。end でダンパーが下りる
  piano(bus, t, midi, dur, v, dest = bus.music) {
    const { ctx } = bus;
    const src = ctx.createBufferSource();
    src.buffer = pianoNote(midi);
    const tone = ctx.createBiquadFilter();                 // 弱く弾くほど丸い音
    tone.type = "lowpass"; tone.frequency.value = 1400 + 7000 * v * v; tone.Q.value = 0.4;
    const g = ctx.createGain();
    const end = t + Math.max(0.1, dur);
    g.gain.setValueAtTime(Math.pow(v, 1.4) * 0.55, t);
    g.gain.setTargetAtTime(0.0001, end, 0.11);
    src.connect(tone).connect(g).connect(dest);
    send(bus, g, bus.rev, 0.24);
    src.start(t);
    src.stop(Math.min(t + src.buffer.duration, end + 0.8));
    return g;
  },
  // ホーン（フリューゲルホルン風）：やわらかい息の音。吹き始めは音程が少し下から入り、ふくらんでから
  // 少し遅れてビブラートがかかる。明るさは音の大きさについていく
  horn(bus, t, midi, dur, v) {
    const { ctx } = bus;
    const f = mtof(midi);
    const end = t + Math.max(0.2, dur);
    const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = "triangle"; o2.frequency.value = f;
    const m2 = ctx.createGain(); m2.gain.value = 0.6;
    for (const osc of [o, o2]) {
      osc.detune.setValueAtTime(-35, t);
      osc.detune.linearRampToValueAtTime(0, t + 0.07);
    }
    const vib = ctx.createOscillator(); vib.frequency.value = 5.2;
    const vibG = ctx.createGain();
    vibG.gain.setValueAtTime(0, t);
    vibG.gain.linearRampToValueAtTime(0, t + 0.25);
    vibG.gain.linearRampToValueAtTime(9, t + 0.6);
    vib.connect(vibG); vibG.connect(o.detune); vibG.connect(o2.detune);
    // 音色：ローパス（大きさについていく）＋ 1.2kHz あたりのふくらみ（金管の鳴り）
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 0.7;
    lp.frequency.setValueAtTime(350, t);
    lp.frequency.linearRampToValueAtTime(900 + 1400 * v, t + 0.12);
    lp.frequency.setValueAtTime(900 + 1400 * v, Math.max(t + 0.13, end - 0.05));
    lp.frequency.exponentialRampToValueAtTime(400, end + 0.2);
    const pk = ctx.createBiquadFilter(); pk.type = "peaking"; pk.frequency.value = 1150; pk.Q.value = 1.1; pk.gain.value = 5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v * 0.075, t + 0.09);
    g.gain.linearRampToValueAtTime(v * 0.09, Math.max(t + 0.1, end - 0.1));   // 少しずつふくらむ
    g.gain.exponentialRampToValueAtTime(0.0001, end + 0.18);
    o.connect(lp); o2.connect(m2).connect(lp);
    lp.connect(pk).connect(g).connect(bus.music);
    // 息の音
    const br = noiseHit(bus, t, { freq: Math.min(4000, f * 3), Q: 0.8, peak: v * 0.012, decay: Math.max(0.2, dur), dest: g });
    send(bus, g, bus.rev, 0.35);
    send(bus, g, bus.delay, 0.1);
    for (const x of [o, o2, vib]) { x.start(t); x.stop(end + 0.25); }
  },
  // 古いレコードから抜いたようなキック：808 のように伸ばさず、短く丸い
  dustyKick(bus, t, v) {
    const { ctx } = bus;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(56, t + 0.045);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v * 0.8, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900;
    o.connect(g).connect(lp).connect(bus.drums);
    o.start(t); o.stop(t + 0.35);
    noiseHit(bus, t, { type: "lowpass", freq: 3200, Q: 0.5, peak: v * 0.16, decay: 0.012 });   // ビーターの当たり
    bus.duck(t, v * 0.5);
  },
  // スネア：胴鳴りと響き（部屋の残響を多め）。弱い音は胴だけ
  dustySnare(bus, t, v) {
    const { ctx } = bus;
    const o = ctx.createOscillator(); o.type = "triangle";
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(160, t + 0.07);
    const g = ctx.createGain();
    env(g, t, v * 0.38, 0.002, 0.0001, t + 0.11);
    o.connect(g).connect(bus.drums);
    o.start(t); o.stop(t + 0.13);
    const n = noiseHit(bus, t, { freq: 2100, Q: 0.6, peak: v * 0.42, decay: v < 0.5 ? 0.07 : 0.2 });
    send(bus, n, bus.rev, v < 0.5 ? 0.1 : 0.45);
  },
  // ハイハット：小さく、やわらかく
  softHat(bus, t, v) {
    noiseHit(bus, t, { freq: 8500, Q: 0.9, peak: v * 0.17 * (0.85 + Math.random() * 0.3), decay: 0.035 });
  },
};

/* ============================================================
 * ピアノの音（PIANO）：録音した音は使わず、弦の振動を計算して作る
 * ------------------------------------------------------------
 * - 1つの音 = 弦の倍音（基音の2倍、3倍…）の重ね合わせ。本物の弦は高い倍音ほど少しずつ高めにずれる（inharmonic）
 * - 高い倍音ほど早く消える。どの倍音も「最初に早く減り、そのあと長く残る」2段階で減衰する
 * - 1つの鍵盤で2本の弦がわずかにずれて鳴り、ゆっくりうなる（左右にも少し広がる）
 * - ハンマーの当たる位置の関係で、7〜8倍音のあたりが弱くなる
 * - 打った瞬間のハンマーの音を少し足す
 * 1つの音は最初の1回だけ計算し、あとは使い回す。
 * ============================================================ */
const PIANO = { sampleRate: 44100, partials: 18, strike: 1 / 7.3, detune: 0.9, hammer: 0.05 };
const pianoCache = new Map();

function pianoNote(midi) {
  if (pianoCache.has(midi)) return pianoCache.get(midi);
  const sr = PIANO.sampleRate;
  const f0 = mtof(midi);
  const dur = Math.max(1.4, Math.min(5, 5.2 - (midi - 36) * 0.07));
  const N = Math.floor(sr * dur);
  const L = new Float32Array(N), R = new Float32Array(N);
  const B = 0.00025 * Math.pow(2, (midi - 48) / 18);          // 倍音のずれ（高い音ほど大きい）
  let seed = midi * 9301 + 49297;
  const rnd = () => ((seed = (seed * 233280 + 49297) % 233280) / 233280);

  for (let k = 1; k <= PIANO.partials; k++) {
    const fk = f0 * k * Math.sqrt(1 + B * k * k);
    if (fk > sr * 0.45) break;
    const amp = Math.pow(k, -1.35) * (0.15 + Math.abs(Math.sin(Math.PI * k * PIANO.strike)));
    const tau1 = (dur * 0.16) / (1 + 0.32 * (k - 1));         // はじめの早い減衰（秒）
    const tau2 = tau1 * 5.5;                                   // あとに長く残る減衰
    for (const [side, cents] of [[0, -PIANO.detune * (0.6 + rnd() * 0.6)], [1, PIANO.detune * (0.6 + rnd() * 0.6)]]) {
      const w = (2 * Math.PI * fk * Math.pow(2, cents / 1200)) / sr;
      const c = Math.cos(w), s = Math.sin(w);
      const ph = rnd() * Math.PI * 2;
      let x = Math.cos(ph), y = Math.sin(ph);
      let e1 = 0.68, e2 = 0.32;
      const d1 = Math.exp(-1 / (tau1 * sr)), d2 = Math.exp(-1 / (tau2 * sr));
      const gl = side === 0 ? 0.6 : 0.4, gr = 1 - gl;
      for (let n = 0; n < N; n++) {
        const v = amp * (e1 + e2) * y;
        L[n] += v * gl; R[n] += v * gr;
        const nx = x * c - y * s; y = x * s + y * c; x = nx;
        e1 *= d1; e2 *= d2;
      }
    }
  }
  // ハンマーの音（ごく短い、こもったノイズ）
  let lpv = 0;
  const hn = Math.floor(sr * 0.008);
  for (let n = 0; n < hn; n++) {
    lpv += 0.25 * ((rnd() * 2 - 1) - lpv);
    const v = lpv * PIANO.hammer * 6 * (1 - n / hn);
    L[n] += v; R[n] += v;
  }
  // 立ち上がり 2ms と、終わりのフェード、音量をそろえる
  const att = Math.floor(sr * 0.002), fade = Math.floor(sr * 0.08);
  let peak = 0;
  for (let n = 0; n < N; n++) {
    const a = n < att ? n / att : n > N - fade ? (N - n) / fade : 1;
    L[n] *= a; R[n] *= a;
    peak = Math.max(peak, Math.abs(L[n]), Math.abs(R[n]));
  }
  const k = 0.8 / (peak || 1);
  for (let n = 0; n < N; n++) { L[n] *= k; R[n] *= k; }
  const buf = new AudioBuffer({ numberOfChannels: 2, length: N, sampleRate: sr });
  buf.copyToChannel(L, 0); buf.copyToChannel(R, 1);
  pianoCache.set(midi, buf);
  return buf;
}

/** 使う音を先に計算しておく（鳴らす直前に計算すると、一瞬もたつくことがある） */
export function preparePiano(midis) {
  for (const m of new Set(midis)) pianoNote(m);
}

/** パターンの step 列目を、時刻 t に鳴らす予約をする */
function scheduleStep(bus, p, step, t, sd, mute = {}) {
  const T = p.tracks;
  const on = (k) => !mute[k];
  const dusty = p.kit === "dusty";
  // 人が叩いたような、わずかなずれ（dusty のときだけ。スネアは少し後ろへ）
  const hum = (ms) => (dusty ? t + (Math.random() - 0.5) * ms / 1000 : t);
  if (on("kick") && T.kick[step]) dusty ? INSTR.dustyKick(bus, hum(6), T.kick[step]) : INSTR.kick(bus, t, T.kick[step], p.root);
  if (on("snare") && T.snare[step]) dusty ? INSTR.dustySnare(bus, hum(6) + 0.012, T.snare[step]) : INSTR.snare(bus, t, T.snare[step]);
  if (on("hat") && T.hat[step]) dusty ? INSTR.softHat(bus, hum(10), T.hat[step]) : INSTR.hat(bus, t, T.hat[step]);
  if (on("open") && T.open[step]) INSTR.hat(bus, t, T.open[step], true);
  if (on("bass") && T.bass[step]) { const n = T.bass[step]; INSTR.bass(bus, t, n.midi, n.len * sd * 0.92, n.vel); }
  if (on("lead") && T.lead[step]) {
    const n = T.lead[step];
    if (p.leadInstr === "piano") INSTR.piano(bus, hum(8), n.midi, n.len * sd * 0.95, n.vel);
    else INSTR.lead(bus, t, n.midi, n.len * sd * 0.9, n.vel);
  }
  if (on("chord") && T.chord[step]) {
    const c = T.chord[step];
    if (p.chordInstr === "piano") c.notes.forEach((m, k) => INSTR.piano(bus, t + k * 0.009 + Math.random() * 0.004, m, c.len * sd, c.vel * (k === c.notes.length - 1 ? 0.62 : 0.5)));
    else INSTR.chord(bus, t, c.notes, c.len * sd * 0.95, c.vel);
  }
  if (on("horn") && T.horn?.[step]) {
    const h = T.horn[step];
    if (p.hornInstr === "lead") INSTR.lead(bus, t, h.midi, h.len * sd * 0.9, h.vel * 0.8);   // D：ホーンの役をエレピのメロディの音で
    else INSTR.horn(bus, t, h.midi, h.len * sd, h.vel);
  }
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

/**
 * パターンを、つなぎ目のないループの音にする（表紙のビートで使う）
 * 2回分を作って、2回目だけを切り出す。1回目から響きが続いているので、最後→最初へ戻るところも途切れない
 * 返り値：
 *   buffer   … ループ1回分の音（AudioBuffer）。画面を見ているあいだ、すき間なくくり返し鳴らす
 *   blob     … ループを repeats 回つなげた WAV。バックグラウンドで <audio loop> で鳴らす
 *              （<audio> はファイルの終わりで巻き戻すときに一瞬すき間ができるので、長めにして回数を減らす）
 *   duration … ループ1回の秒数
 */
export async function renderLoop(pattern, { sampleRate = 32000, repeats = 3 } = {}) {
  const sd = 60 / pattern.bpm / 4;
  const loopDur = sd * pattern.steps;
  const lead = 0.02;
  const ctx = new OfflineAudioContext(2, Math.ceil((lead + loopDur * 2 + 0.1) * sampleRate), sampleRate);
  const bus = buildBus(ctx);
  bus.setTempo(pattern.bpm, 0);
  bus.setFx(pattern.fx, 0);
  let t = lead;
  for (let l = 0; l < 2; l++) {
    for (let s = 0; s < pattern.steps; s++) {
      scheduleStep(bus, pattern, s, t + swingOffset(pattern, s, sd), sd);
      t += sd;
    }
  }
  const rendered = await ctx.startRendering();
  const from = Math.round((lead + loopDur) * sampleRate), len = Math.round(loopDur * sampleRate);
  const chans = [0, 1].map((c) => rendered.getChannelData(c).slice(from, from + len));
  const buffer = new AudioBuffer({ numberOfChannels: 2, length: len, sampleRate });
  chans.forEach((d, c) => buffer.copyToChannel(d, c));
  const long = chans.map((d) => {
    const out = new Float32Array(len * repeats);
    for (let r = 0; r < repeats; r++) out.set(d, r * len);
    return out;
  });
  return { buffer, blob: encodeChannels(long, sampleRate), duration: len / sampleRate };
}

function encodeWav(buf) {
  const chans = [];
  for (let c = 0; c < buf.numberOfChannels; c++) chans.push(buf.getChannelData(c));
  return encodeChannels(chans, buf.sampleRate);
}

function encodeChannels(chans, sr) {
  const ch = chans.length, len = chans[0].length;
  const data = new DataView(new ArrayBuffer(44 + len * ch * 2));
  const str = (o, s) => { for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); data.setUint32(4, 36 + len * ch * 2, true); str(8, "WAVE");
  str(12, "fmt "); data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, ch, true);
  data.setUint32(24, sr, true); data.setUint32(28, sr * ch * 2, true); data.setUint16(32, ch * 2, true); data.setUint16(34, 16, true);
  str(36, "data"); data.setUint32(40, len * ch * 2, true);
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
