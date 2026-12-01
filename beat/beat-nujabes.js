/*
 * Nujabes 寄りの曲の組み立て（表紙のビートで使う。試作は image-beat/nujabes-c.js と compare.html の C・D）
 * ------------------------------------------------------------
 * 写真を上半分と下半分に分け、それぞれを「上・中・下」の帯で読む。
 *   1〜2小節目 = 上半分を左から右へ、3〜4小節目 = 下半分を左から右へ（合わせて4小節でひと回り）
 * 2小節のくり返しより長くして、同じことが延々と続く感じをやわらげる。
 *
 * Nujabes らしい「偏り」「間」「余韻」のために
 *   - コードは1小節に1つ。ペダルで響かせ、刻まない（和音が変わるのがゆっくり＝響きが残る）
 *   - 上半分と下半分で、勢い（明暗の差・彩度・きめ）が大きいほうを「濃い半分」、小さいほうを「薄い半分」にする。
 *       濃い半分：ドラムがしっかり入り、メロディは3〜4音、ピアノも弾き直す
 *       薄い半分：キックは少なく、ハイハットとゴーストは無し、メロディは2〜3音
 *   - 薄い半分の終わりの2拍は、ドラムが抜ける（ピアノとホーンの響きだけが残る＝余韻）
 *   - ホーンは4小節で1回だけ。彩度が高いほうの半分の終わりに、長い音で答える
 *   - メロディは、それぞれの半分の中で「問い（左の小節）」と「答え（右の小節）」。答えは同じリズム
 * キー・テンポ・コード進行は写真全体（A）から決める。
 */
import { analyze, sampleImage, makePattern, fillLengths } from "./beat-engine.js?v=202612011357";

export const NUJABES = {
  bpmMin: 84, bpmMax: 92,
  swing: [0.5, 0.58],
  breakBeats: 2,     // 薄い半分の終わりで、ドラムが抜ける拍の数
};

const JAZZ = { minor: [0, 2, 3, 5, 7, 9, 10], major: [0, 2, 4, 5, 7, 9, 11] }; // ドリアン / メジャー

function rng32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp01 = (x) => Math.max(0, Math.min(1, x));

/** 写真を上半分・下半分に分けて、それぞれを読む */
export function readHalves(img) {
  const w = img.width, h = img.height;
  return [0, 1].map((k) => {
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = Math.floor(h / 2);
    cv.getContext("2d").drawImage(img, 0, k * Math.floor(h / 2), w, Math.floor(h / 2), 0, 0, w, Math.floor(h / 2));
    const cells = sampleImage(cv);
    return { cells, f: analyze(cells) };
  });
}

/** 列ごとの目立つ点（横に続く線は割り引く） */
function salient(cells) {
  const C = cells.length, R = cells[0].length;
  const score = cells.map((col) => {
    const colL = col.reduce((a, k) => a + k.l, 0) / R;
    return col.map((k) => Math.abs(k.l - colL) * 1.2 + k.t * 2 + k.s * 0.35);
  });
  const rowMean = new Array(R).fill(0);
  for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) rowMean[r] += score[c][r] / C;
  return score.map((col) => {
    let row = 0, s = -Infinity;
    col.forEach((v, r) => { const x = v - 0.9 * rowMean[r]; if (x > s) { s = x; row = r; } });
    return { row, s };
  });
}

/**
 * A：写真全体の makePattern、halves：readHalves の結果
 * 返すパターンは 64 列（4小節）。layout: "halves"（表示用：前半は上半分、後半は下半分）
 */
export function nujabesPattern(A, halves) {
  const rnd = rng32(A.variation * 131 + 4242 + halves[0].f.hash);
  const HS = 32;                       // 半分ぶん（2小節）の列数
  const S = HS * 2;
  const R = halves[0].cells[0].length;

  // --- 写真全体から：キー、コード（A の4つを1小節に1つずつ）、テンポ、跳ね ---
  const progression = A.tracks.chord.filter(Boolean);
  const scale = JAZZ[A.mode];
  const base = 60 + A.root - (A.root > 7 ? 12 : 0);       // 主音を G#3〜G4 に（コードより上で鳴るように）
  const degMidi = (d) => base + scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
  const maxDeg = 11;
  const minDeg = 2;
  const rowToDeg = (r) => minDeg + Math.round((1 - r / (R - 1)) * (maxDeg - minDeg));
  const chordOfBar = (bar) => progression[bar % progression.length];
  const toChordTone = (d, bar) => {
    const c = chordOfBar(bar);
    const pcs = new Set(c.notes.map((m) => m % 12).concat([c.root]));
    for (const off of [0, 1, -1, 2, -2]) if (pcs.has(degMidi(d + off) % 12)) return d + off;
    return d;
  };

  // --- 上半分・下半分の性格：勢いの大きいほうが「濃い」、彩度の高いほうでホーン ---
  const secs = halves.map((h) => ({ ...h, P: makePattern(h.f, A.variation), best: salient(h.cells) }));
  const dense = secs[0].P.energy >= secs[1].P.energy ? 0 : 1;
  const hornSec = secs[0].f.meanS >= secs[1].f.meanS ? 0 : 1;
  const light = 1 - dense;

  const tracks = {
    kick: new Array(S).fill(0), snare: new Array(S).fill(0), hat: new Array(S).fill(0), open: new Array(S).fill(0),
    bass: new Array(S).fill(null), lead: new Array(S).fill(null), chord: new Array(S).fill(null), horn: new Array(S).fill(null),
  };
  const marks = new Array(S).fill(0);

  secs.forEach((sec, k) => {
    const o = k * HS;                       // この半分の始まりの列
    const isDense = k === dense;
    const cols = sec.f.cols;
    const D = sec.P.tracks;
    const lvl = isDense ? 1 : 0.8;          // 薄い半分は全体に少し弱く
    for (let i = 0; i < HS; i++) marks[o + i] = sec.best[i].row;

    // ドラム：この半分の「下の帯」でキック、「中の帯」でゴースト、「上の帯」でハイハット（A の読み方と同じ）
    for (let i = 0; i < HS; i++) {
      const j = o + i;
      if (D.kick[i]) tracks.kick[j] = isDense || i % 16 === 0 || (i % 8 === 0 && rnd() < 0.5) ? D.kick[i] * lvl : 0;
      if (D.snare[i] >= 0.85) tracks.snare[j] = 0.85 * lvl;                     // 2拍目・4拍目
      else if (D.snare[i] && isDense && i < HS - 2) tracks.snare[j] = D.snare[i] * 0.8;   // ゴースト（濃い半分だけ）
      if (isDense && i % 2 === 0 && D.hat[i]) tracks.hat[j] = Math.min(0.65, D.hat[i]);
      if (!isDense && i % 4 === 2 && D.hat[i] && i < 16) tracks.hat[j] = Math.min(0.4, D.hat[i]);   // 薄い半分は裏だけ、少しだけ
    }
    // 余韻：薄い半分の終わりの数拍はドラムが抜ける
    if (!isDense) {
      for (let i = HS - NUJABES.breakBeats * 4; i < HS; i++) { tracks.kick[o + i] = 0; tracks.snare[o + i] = 0; tracks.hat[o + i] = 0; }
    }

    // メロディ：左の小節が「問い」、右の小節が同じリズムで「答え」
    const nMotif = isDense ? (sec.P.energy > 0.55 ? 4 : 3) : (sec.P.energy > 0.55 ? 3 : 2);
    const cand = [];
    for (let i = 0; i < 14; i++) {
      const s = sec.best[i].s + cols[i].diff + (i % 4 === 0 ? 0.08 : 0) + rnd() * 0.05;
      cand.push({ i, s: i % 2 === 0 ? s : s - 0.25 });
    }
    cand.sort((a, b) => b.s - a.s);
    const pos = [];
    let odd = 0;
    for (const p of cand) {
      if (pos.length >= nMotif) break;
      if (pos.some((q) => Math.abs(q - p.i) < 3)) continue;
      if (p.i % 2 === 1) { if (odd) continue; odd++; }
      pos.push(p.i);
    }
    pos.sort((a, b) => a - b);
    let prevD = null, same = 0;
    for (const half of [0, 1]) {
      const bar = k * 2 + half;
      pos.forEach((p0, n) => {
        const i = p0 + half * 16;
        let d = rowToDeg(sec.best[i].row);
        if (prevD !== null && Math.abs(d - prevD) > 3) d = prevD + Math.sign(d - prevD) * 3;
        if (n === 0 || i % 4 === 0) d = toChordTone(d, bar);
        if (half === 1 && n === pos.length - 1) d = toChordTone(Math.min(d, prevD ?? d), bar);
        d = Math.max(minDeg, Math.min(maxDeg, d));
        if (d === prevD && same >= 1) d += d > (minDeg + maxDeg) / 2 ? -1 : 1;   // 同じ音は2回まで
        same = d === prevD ? same + 1 : 0;
        prevD = d;
        tracks.lead[o + i] = { midi: degMidi(d), len: 1, vel: clamp01((0.5 + (n === 0 ? 0.12 : 0) + cols[i].top.s * 0.25) * lvl) };
        marks[o + i] = Math.round((1 - d / maxDeg) * (R - 1));
      });
    }

    // ピアノ：1小節に1つのコードを、ペダルで響かせる。濃い半分だけ、中の帯が細かい3拍目にそっと弾き直す
    for (const half of [0, 1]) {
      const bar = k * 2 + half;
      const at = o + half * 16;
      const c = chordOfBar(bar);
      tracks.chord[at] = { ...c, len: 16, vel: 0.6 * lvl };
      if (isDense && cols[half * 16 + 8].mid.t > 0.05 && rnd() < 0.6) {
        tracks.chord[at].len = 8;
        tracks.chord[at + 8] = { ...c, len: 8, vel: 0.42 };
      }
      // ベース：小節の頭に根音。濃い半分は3拍目のキックでもう1回
      const root = 33 + ((c.root - 9 + 12) % 12);
      tracks.bass[at] = { midi: root, len: 1, vel: 0.6 * lvl };
      if (isDense) {
        const again = [8, 10, 6].map((x) => at + x).find((j) => tracks.kick[j]);
        if (again) tracks.bass[again] = { midi: root + (rnd() < 0.3 ? 7 : 0), len: 1, vel: 0.5 };
      }
    }

    // ホーン：4小節で1回。彩度が高いほうの半分の終わりに、長い音で（ドラムが抜けたあとも響く）
    if (k === hornSec) {
      let hs = 22, hv = -1;
      for (let i = 20; i < 28; i += 2) {
        const v = cols[i].top.s + cols[i].mid.s + cols[i].chroma;
        if (v > hv) { hv = v; hs = i; }
      }
      const bar = k * 2 + 1;
      const hornMidi = (d) => { let m = degMidi(d); while (m > 72) m -= 12; while (m < 55) m += 12; return m; };
      const d1 = toChordTone(Math.max(2, Math.min(maxDeg, rowToDeg(sec.best[hs].row))), bar);
      tracks.horn[o + hs] = { midi: hornMidi(d1), len: 3, vel: 0.9 };
      let m2 = tracks.horn[o + hs].midi;
      for (const off of [-1, -2, -3, 1, 2, 3]) {
        const m = hornMidi(toChordTone(d1 + off, bar));
        if (m !== m2) { m2 = m; break; }
      }
      tracks.horn[o + hs + 3] = { midi: m2, len: HS - hs - 3 + 4, vel: 0.85 };   // 次の小節の頭まで伸ばす
    }
  });

  fillLengths(tracks.lead, 6);
  fillLengths(tracks.bass, 8);

  const bpm = Math.round(NUJABES.bpmMin + A.energy * (NUJABES.bpmMax - NUJABES.bpmMin));
  const swing = Math.round((NUJABES.swing[0] + (1 - A.energy) * (NUJABES.swing[1] - NUJABES.swing[0])) * 100) / 100;
  return {
    ...A, steps: S, bpm, swing, halfTime: false,
    kit: "dusty", leadInstr: "piano", chordInstr: "piano", layout: "halves",
    dense, light, hornSec,
    tracks, marks,
    fx: { ...A.fx, crackle: clamp01(A.fx.crackle + 0.1), tone: Math.min(A.fx.tone, 7000), wobble: Math.max(A.fx.wobble, 0.5) },
  };
}

/** C で使うピアノの音（先に計算しておくため） */
export function pianoNotesOf(p) {
  const out = [];
  p.tracks.lead.forEach((n) => n && out.push(n.midi));
  p.tracks.chord.forEach((c) => c && out.push(...c.notes));
  return out;
}

/**
 * 表紙で鳴らすパターン（テストページの D）：上の組み立てを、A と同じ音色で鳴らす
 * （808 のドラム、エレピのコードとメロディ。答えのフレーズもエレピのメロディの音で）
 */
export function patternD(img) {
  const f = analyze(sampleImage(img));
  const whole = makePattern(f, 0);
  const C = nujabesPattern(whole, readHalves(img));
  return { ...C, kit: undefined, leadInstr: undefined, chordInstr: undefined, hornInstr: "lead", fx: whole.fx };
}
