/*
 * 画像 → ビートの「楽譜」をつくる部分（音は鳴らさない）
 * ------------------------------------------------------------
 * 画像を左から右へ BEAT_CONFIG.steps 列（16分音符ひとつ＝1列）、上から下へ rows 段に分けて読み、
 * 各マスの明るさ・彩度・色相・きめ（細かい明暗の変化）からパターンを決める。
 *
 *   画像全体のようす
 *     - 明暗の差・彩度・きめが大きいほど、テンポが速く、音数が多い
 *     - 色の主役（彩度の高い色相）でキー（主音）が決まる。色相環を五度圏に重ねている
 *     - 暖色で明るいとメジャー、寒色や暗いとマイナー
 *     - とても暗くて静かな画像はハーフタイム（スネアが小節の3拍目だけ）
 *   列ごとのようす
 *     - 下の帯が暗い・きめが大きい列 → キック
 *     - 真ん中の帯のきめ → スネアのゴースト
 *     - 上の帯の明るさ・きめ → ハイハット（とても明るいとオープンハイハット）
 *     - その列でいちばん目立つ点の高さ → メロディの音の高さ（上ほど高い）
 *     - 8列ごとの色相 → コード進行（7th・9th のジャジーな進行から選ぶ）
 *   音色づくり（Lo-fi の質感）
 *     - きめが大きい（ざらついた）写真ほどレコードのノイズが多い
 *     - 彩度が低いほどテープの揺れが大きく、暗いほど音がこもる
 *
 * Web に組み込むとき：sampleImage() と makePattern() だけ使えばよい（DOM は canvas しか使わない）。
 * 同じ画像・同じ variation なら、いつも同じパターンになる。
 */

export const BEAT_CONFIG = {
  steps: 32,      // 2小節 × 16分音符（画像を横にこの数に分ける）
  rows: 24,       // 画像を縦にこの数に分ける（メロディの音の高さの細かさ）
  block: 6,       // 1マスを何ピクセル四方で読むか（きめの計算に使う）
  bpmMin: 70,     // Lo-fi / ジャジーヒップホップくらいのテンポ
  bpmMax: 98,
};

export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export const SCALES = {
  major: { label: "メジャー", full: [0, 2, 4, 5, 7, 9, 11], pent: [0, 2, 4, 7, 9], chords: [0, 3, 4, 5] }, // I IV V vi
  minor: { label: "マイナー", full: [0, 2, 3, 5, 7, 8, 10], pent: [0, 3, 5, 7, 10], chords: [0, 5, 6, 3] }, // i VI VII iv
};

export const DRUM_TRACKS = ["kick", "snare", "hat", "open"];
export const NOTE_TRACKS = ["bass", "lead"];

/* ---------- 画像を読む ---------- */

/** 画像（img / ImageBitmap / canvas）を steps × rows のマスに分けて、マスごとの値を返す */
export function sampleImage(source, steps = BEAT_CONFIG.steps, rows = BEAT_CONFIG.rows) {
  const B = BEAT_CONFIG.block;
  const W = steps * B, H = rows * B;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high";
  g.drawImage(source, 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data;

  const cells = [];
  for (let c = 0; c < steps; c++) {
    const col = [];
    for (let r = 0; r < rows; r++) {
      let R = 0, G = 0, Bl = 0, L = 0, L2 = 0;
      for (let y = 0; y < B; y++) {
        for (let x = 0; x < B; x++) {
          const i = ((r * B + y) * W + (c * B + x)) * 4;
          const rr = px[i] / 255, gg = px[i + 1] / 255, bb = px[i + 2] / 255;
          const l = 0.2126 * rr + 0.7152 * gg + 0.0722 * bb;
          R += rr; G += gg; Bl += bb; L += l; L2 += l * l;
        }
      }
      const n = B * B;
      const { h, s } = rgbToHs(R / n, G / n, Bl / n);
      const l = L / n;
      const t = Math.sqrt(Math.max(0, L2 / n - l * l)); // マスの中の明暗のばらつき＝きめ
      col.push({ l, s, h, t, rgb: [R / n, G / n, Bl / n] });
    }
    cells.push(col);
  }
  return cells;
}

function rgbToHs(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  let h = 0;
  if (d > 1e-6) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = d < 1e-6 ? 0 : d / (1 - Math.abs(2 * l - 1) + 1e-6);
  return { h, s: Math.min(1, s) };
}

/** マスの値から、画像全体と列ごとの特徴を出す */
export function analyze(cells) {
  const C = cells.length, R = cells[0].length;
  const N = C * R;
  let sumL = 0, sumL2 = 0, sumS = 0, sumT = 0, warm = 0, wsum = 0, hash = 2166136261;
  const hueHist = new Float32Array(12);

  for (let c = 0; c < C; c++) {
    for (let r = 0; r < R; r++) {
      const k = cells[c][r];
      sumL += k.l; sumL2 += k.l * k.l; sumS += k.s; sumT += k.t;
      const w = k.s * (1 - Math.abs(2 * k.l - 1)); // 色みの強さ（真っ白・真っ黒は色として数えない）
      hueHist[Math.floor(k.h / 30) % 12] += w;
      warm += w * (1 + Math.cos(((k.h - 30) * Math.PI) / 180)) / 2; // 橙=1、青=0
      wsum += w;
      hash = Math.imul(hash ^ Math.round(k.l * 255), 16777619) >>> 0;
      hash = Math.imul(hash ^ Math.round(k.h), 16777619) >>> 0;
    }
  }
  const meanL = sumL / N;
  const stdL = Math.sqrt(Math.max(0, sumL2 / N - meanL * meanL));
  const meanS = sumS / N;
  const meanT = sumT / N;
  const warmth = wsum > 0.5 ? warm / wsum : 0.5;
  const colorful = wsum / N; // 0..0.5 くらい

  let domBin = 0;
  for (let i = 1; i < 12; i++) if (hueHist[i] > hueHist[domBin]) domBin = i;

  const band = (c, f0, f1) => {
    const r0 = Math.floor(R * f0), r1 = Math.floor(R * f1);
    let l = 0, s = 0, t = 0;
    for (let r = r0; r < r1; r++) { l += cells[c][r].l; s += cells[c][r].s; t += cells[c][r].t; }
    const n = r1 - r0;
    return { l: l / n, s: s / n, t: t / n };
  };

  const cols = [];
  for (let c = 0; c < C; c++) {
    // となりの列との明暗の差（縦の輪郭がある列ほど大きい）
    const nb = c === 0 ? 1 : c - 1;
    let diff = 0;
    for (let r = 0; r < R; r++) diff += Math.abs(cells[c][r].l - cells[nb][r].l);
    diff /= R;

    // その列でいちばん目立つ点：周りより明るい / 暗い、きめが大きい、色が濃い
    let colL = 0;
    for (let r = 0; r < R; r++) colL += cells[c][r].l;
    colL /= R;
    let hiRow = 0, hiScore = -1;
    for (let r = 0; r < R; r++) {
      const k = cells[c][r];
      const sc = Math.abs(k.l - colL) * 1.2 + k.t * 2 + k.s * 0.35;
      if (sc > hiScore) { hiScore = sc; hiRow = r; }
    }

    // 列の色相（色みの強さで重みをつけた平均。円なのでベクトルで平均する）
    let hx = 0, hy = 0;
    for (let r = 0; r < R; r++) {
      const k = cells[c][r];
      const w = k.s * (1 - Math.abs(2 * k.l - 1));
      hx += Math.cos((k.h * Math.PI) / 180) * w;
      hy += Math.sin((k.h * Math.PI) / 180) * w;
    }
    const hue = ((Math.atan2(hy, hx) * 180) / Math.PI + 360) % 360;

    cols.push({
      top: band(c, 0, 1 / 3), mid: band(c, 1 / 3, 2 / 3), bot: band(c, 2 / 3, 1),
      diff, hiRow, hiScore, hue, chroma: Math.hypot(hx, hy) / R, l: colL,
    });
  }

  return { steps: C, rows: R, meanL, stdL, meanS, meanT, warmth, colorful, domBin, hueHist, cols, hash };
}

/* ---------- パターンを組む ---------- */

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

/** 特徴からパターンを組む。variation を変えると同じ画像から別のパターンになる */
export function makePattern(f, variation = 0) {
  const rnd = rng32(f.hash + variation * 7919);
  const S = f.steps, R = f.rows;
  const cols = f.cols;

  // 画像の「勢い」：明暗の差・彩度・きめ
  const energy = clamp01(
    clamp01(f.stdL / 0.28) * 0.4 + clamp01(f.meanS / 0.55) * 0.3 + clamp01(f.meanT / 0.09) * 0.3
  );
  const bpm = Math.round(BEAT_CONFIG.bpmMin + energy * (BEAT_CONFIG.bpmMax - BEAT_CONFIG.bpmMin));
  // Lo-fi はいつも少し跳ねる。勢いが小さく暖かい写真ほどよく跳ねる
  const swing = Math.round((0.3 + clamp01((1 - energy) * 0.7 + (f.warmth - 0.5) * 0.4) * 0.3) * 100) / 100;

  // キー：いちばん多い色相を五度圏に重ねる。色が無い（モノクロ）ときは明るさで決める
  const root = f.colorful > 0.02 ? (f.domBin * 7) % 12 : Math.floor(f.meanL * 11.99);
  const modeKey = f.warmth * 0.6 + f.meanL * 0.4 > 0.48 && f.colorful > 0.02 ? "major" : "minor";
  const scale = SCALES[modeKey];
  const halfTime = f.meanL < 0.3 && energy < 0.42;

  const tracks = {
    kick: new Array(S).fill(0), snare: new Array(S).fill(0),
    hat: new Array(S).fill(0), open: new Array(S).fill(0),
    bass: new Array(S).fill(null), lead: new Array(S).fill(null), chord: new Array(S).fill(null),
  };

  // --- スネア（バックビート） ---
  const backbeats = halfTime ? [8, 24] : [4, 12, 20, 28];
  for (const s of backbeats) if (s < S) tracks.snare[s] = 0.9;

  // --- キック ---
  const kickScore = cols.map((c, i) => {
    let pos = i % 16 === 0 ? 2 : i % 4 === 0 ? 0.35 : i % 2 === 0 ? 0.12 : 0;
    if (i % 4 === 3) pos += 0.05; // 裏の16分も少しだけ候補に
    return (1 - c.bot.l) * 0.55 + clamp01(c.bot.t / 0.12) * 0.35 + clamp01(c.diff / 0.15) * 0.2 + pos + rnd() * 0.25;
  });
  const nKick = 4 + Math.round(energy * 6);
  pick(kickScore, nKick, (i, chosen) =>
    !chosen.has(i - 1) && !chosen.has((i + 1) % S) && !chosen.has((i - 1 + S) % S) && (!tracks.snare[i] || energy > 0.7)
  ).forEach((i) => (tracks.kick[i] = clamp01(0.7 + kickScore[i] * 0.2)));
  tracks.kick[0] = 1;

  // --- スネアのゴースト ---
  const ghostScore = cols.map((c, i) => clamp01(c.mid.t / 0.1) + c.diff + rnd() * 0.3 - (i % 2 === 0 ? 0.2 : 0));
  pick(ghostScore, Math.round(energy * 4), (i, chosen) =>
    !tracks.snare[i] && !tracks.snare[i - 1] && !tracks.snare[(i + 1) % S] && !chosen.has(i - 1) && !chosen.has(i + 1))
    .forEach((i) => (tracks.snare[i] = 0.22 + rnd() * 0.15));
  if (energy > 0.6 && rnd() < 0.5) { tracks.snare[S - 2] ||= 0.5; tracks.snare[S - 1] ||= 0.7; } // 終わりのフィル

  // --- ハイハット ---
  const hatThr = 1.35 - energy * 0.5;
  for (let i = 0; i < S; i++) {
    const c = cols[i];
    const sc = c.top.l * 0.4 + clamp01(c.top.t / 0.1) * 0.6 + rnd() * 0.25;
    const eighth = i % 2 === 0;
    if (eighth || sc > hatThr) {
      if (halfTime && !eighth) continue;
      let v = 0.3 + c.top.l * 0.35 + (i % 4 === 2 ? 0.15 : 0);
      if (!eighth) v *= 0.7;
      tracks.hat[i] = clamp01(v);
    }
  }
  let opens = 0;
  for (let i = 6; i < S && opens < 2; i += 8) {
    if (cols[i].top.l > 0.62 - rnd() * 0.15) { tracks.open[i] = 0.6; tracks.hat[i] = 0; opens++; }
  }

  // --- コード（8列＝半小節ごと。2小節で4つ）---
  // 進行は PROGRESSIONS から、画像の主な色相と variation で選ぶ。鮮やかな写真ほど 9th を足して厚くする
  const progs = PROGRESSIONS[modeKey];
  const prog = progs[(f.domBin + Math.floor(f.meanL * 4) + variation) % progs.length];
  const rich = f.meanS > 0.28;
  const chordRoots = [];
  let prevVoicing = null;
  for (let k = 0; k < S / 8; k++) {
    const [off, q0] = prog[k % prog.length];
    const q = rich ? (UPGRADE[q0] || q0) : q0;
    const cRoot = (root + off) % 12;
    chordRoots.push(cRoot);
    const notes = voice(cRoot, QUALITY[q], prevVoicing);
    prevVoicing = notes;
    // 区切りの少し前で弾き直す（食い気味のコード）。上の帯の彩度が高い区切りほど起きやすい
    const push = k > 0 && rnd() < 0.2 + cols[k * 8 - 2].top.s * 0.6;
    const at = push ? k * 8 - 2 : k * 8;
    tracks.chord[at] = { notes, len: push ? 10 : 8, vel: 0.55 + f.meanS * 0.35, name: NOTE_NAMES[cRoot] + LABEL[q], root: cRoot };
    if (push) {
      // 食い気味にした分、前のコードを短くする
      for (let j = at - 1; j >= 0; j--) if (tracks.chord[j]) { tracks.chord[j].len = at - j; break; }
    }
  }
  // その列で鳴っているコードの根音（食い気味のコードも反映）
  const rootAtStep = [];
  let curRoot = chordRoots[0];
  for (let i = 0; i < S; i++) { if (tracks.chord[i]) curRoot = tracks.chord[i].root; rootAtStep.push(curRoot); }
  const chordRootAt = (i) => rootAtStep[i];

  // --- ベース（コードの根音。ときどき5度・オクターブ）---
  const bassHint = new Array(S);
  for (let i = 0; i < S; i++) bassHint[i] = 33 + ((chordRootAt(i) - 9 + 12) % 12); // A1〜G#2
  for (let i = 0; i < S; i++) {
    const c = cols[i];
    const onKick = tracks.kick[i] > 0;
    const offbeat = i % 4 === 3 && c.bot.s > 0.25 && rnd() < 0.25 + energy * 0.4;
    if (onKick || offbeat) {
      const r = rnd();
      const jump = offbeat ? (r < 0.4 ? 7 : r < 0.6 ? 12 : 0) : 0;
      tracks.bass[i] = { midi: bassHint[i] + jump, len: 1, vel: 0.65 + c.bot.s * 0.3 };
    }
  }
  fillLengths(tracks.bass, 6);

  // --- メロディ ---
  const pent = scale.pent;
  const leadBase = 60 + (root > 6 ? root - 12 : root);
  const span = pent.length * 2; // 2オクターブ
  const leadHint = cols.map((c) => {
    const deg = Math.round((1 - c.hiRow / (R - 1)) * (span - 1));
    return leadBase + pent[deg % pent.length] + 12 * Math.floor(deg / pent.length);
  });
  const leadScore = cols.map((c, i) => c.hiScore + (i % 2 === 0 ? 0.15 : 0) + (i % 4 === 0 ? 0.1 : 0) + rnd() * 0.3);
  const nLead = Math.round(S * (0.1 + energy * 0.16)); // Lo-fi のメロディは少なめ
  pick(leadScore, nLead, () => true).forEach((i) => {
    tracks.lead[i] = { midi: leadHint[i], len: 1, vel: 0.5 + clamp01(cols[i].chroma * 2) * 0.4 };
  });
  fillLengths(tracks.lead, 4);

  return {
    steps: S, bpm, swing, root, mode: modeKey, halfTime, energy, variation,
    keyLabel: `${NOTE_NAMES[root]} ${scale.label}`,
    tracks, hints: { bass: bassHint, lead: leadHint },
    // Lo-fi の質感（beat-audio.js で使う）
    fx: {
      crackle: clamp01(0.25 + f.meanT / 0.09 * 0.6),      // レコードのノイズ
      wobble: clamp01(0.35 + (1 - f.meanS / 0.55) * 0.5), // テープの揺れ
      tone: 3200 + clamp01(f.meanL / 0.6) * 6000,         // こもり具合（音の上限 Hz）
    },
    // 画像の上に描くための情報（メロディの点の位置）
    marks: cols.map((c) => c.hiRow),
  };
}

/* ---------- ジャジーなコード ---------- */
// 進行：[主音からの半音数, 和音の種類]。2小節で4つ
const PROGRESSIONS = {
  major: [
    [[5, "maj7"], [4, "7"], [9, "m7"], [7, "m7"]],    // IVmaj7 – III7 – vim7 – vm7（シティポップ / ネオソウルの定番）
    [[5, "maj7"], [4, "m7"], [2, "m7"], [0, "maj7"]], // IVmaj7 – iiim7 – iim7 – Imaj7（ゆったり下っていく）
    [[2, "m7"], [7, "7"], [0, "maj7"], [9, "m7"]],    // iim7 – V7 – Imaj7 – vim7（ツーファイブ）
    [[0, "maj7"], [9, "m7"], [2, "m7"], [7, "7"]],    // Imaj7 – vim7 – iim7 – V7
  ],
  minor: [
    [[0, "m7"], [5, "m7"], [10, "7"], [3, "maj7"]],   // im7 – ivm7 – bVII7 – bIIImaj7
    [[0, "m7"], [8, "maj7"], [3, "maj7"], [10, "7"]], // im7 – bVImaj7 – bIIImaj7 – bVII7
    [[2, "m7b5"], [7, "7"], [0, "m7"], [0, "m7"]],    // iim7b5 – V7 – im7（マイナーのツーファイブ）
    [[0, "m7"], [3, "maj7"], [5, "m7"], [7, "m7"]],   // im7 – bIIImaj7 – ivm7 – vm7
  ],
};
const QUALITY = {
  maj7: [0, 4, 7, 11], maj9: [0, 4, 7, 11, 14], "7": [0, 4, 7, 10], "9": [0, 4, 10, 14],
  m7: [0, 3, 7, 10], m9: [0, 3, 7, 10, 14], m7b5: [0, 3, 6, 10],
};
const UPGRADE = { maj7: "maj9", m7: "m9", "7": "9" };
const LABEL = { maj7: "maj7", maj9: "maj9", "7": "7", "9": "9", m7: "m7", m9: "m9", m7b5: "m7♭5" };

/** 鍵盤の真ん中あたり（E3〜E5）に収まり、前のコードからなるべく動かない並べ方にする */
function voice(rootPc, intervals, prev) {
  const center = prev ? prev.reduce((a, b) => a + b, 0) / prev.length : 62;
  // 根音はベースが弾くので、5音以上のときは根音を抜く
  const ivs = intervals.length >= 5 ? intervals.slice(1) : intervals;
  let best = null, bestD = Infinity;
  for (let base = 40; base <= 64; base++) {
    if ((base - rootPc) % 12 !== 0) continue;
    const notes = ivs.map((iv) => base + iv);
    const lo = Math.min(...notes), hi = Math.max(...notes);
    if (lo < 52 || hi > 76) continue;
    const d = Math.abs(notes.reduce((a, b) => a + b, 0) / notes.length - center);
    if (d < bestD) { bestD = d; best = notes; }
  }
  return best || ivs.map((iv) => 55 + ((rootPc - 7 + 12) % 12) + iv);
}

/** score の高い順に、ok() を満たす添字を n 個選ぶ */
function pick(score, n, ok) {
  const order = score.map((s, i) => i).sort((a, b) => score[b] - score[a]);
  const out = [];
  const chosen = new Set();
  for (const i of order) {
    if (out.length >= n) break;
    if (ok(i, chosen)) { out.push(i); chosen.add(i); }
  }
  return out;
}

/** 音を、次の音の手前まで（最大 max 列）伸ばす */
export function fillLengths(arr, max) {
  const S = arr.length;
  for (let i = 0; i < S; i++) {
    if (!arr[i]) continue;
    let len = 1;
    while (len < max && !arr[(i + len) % S] && i + len < S) len++;
    arr[i].len = len;
  }
}

export function chordName(notes) {
  const [a, b, c] = notes;
  const q = b - a === 3 ? (c - a === 6 ? "dim" : "m") : "";
  return NOTE_NAMES[a % 12] + q;
}

/** 画像から一気にパターンまで */
export function imageToPattern(source, variation = 0) {
  const features = analyze(sampleImage(source));
  return { features, pattern: makePattern(features, variation) };
}
