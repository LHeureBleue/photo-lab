/*
 * ビートに合わせて、円から波紋が広がるオブジェクト（画面の右下）
 * ------------------------------------------------------------
 * beat-link.js から、音が鳴るたびに hit() が呼ばれ、毎フレーム draw() が呼ばれる。
 * 色はページの文字色（黒）の濃淡だけ。音が止まると、波紋が消えてから円もうすれていく。
 *
 *   キック    … 中心から外へ、太めの波紋
 *   スネア    … 円の途中から外へ、点線の波紋
 *   ハイハット … 円のふちが細かくさざめく
 *   コード    … 円の外へ、ゆっくり大きな波紋
 *   メロディ  … 円の上に点が灯る（音が高いほど、時計の12時から右回りに進んだ位置）
 */
export const RINGS = {
  radius: 0.3,     // 円の半径（canvas の幅に対して）
  kick: { from: 0.12, to: 1.5, life: 0.9, width: 1.8, alpha: 0.9 },
  snare: { from: 0.55, to: 1.3, life: 0.6, width: 1.1, alpha: 0.7, dash: [2, 4] },
  hat: { from: 0.94, to: 1.08, life: 0.22, width: 0.7, alpha: 0.35 },
  open: { from: 0.9, to: 1.25, life: 0.5, width: 0.8, alpha: 0.4 },
  chord: { from: 1, to: 1.65, life: 2.2, width: 0.9, alpha: 0.35 },
  baseAlpha: 0.3,  // 鳴っているあいだの、元の円の濃さ
};

export function createRings(canvas) {
  const g = canvas.getContext("2d");
  const color = getComputedStyle(document.body).color || "#111";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const waves = [];   // { kind, born, v }
  const dots = [];    // { angle, born, v }
  let base = 0;       // 元の円の濃さ（0〜1。鳴り始めると濃くなり、止まるとうすれる）
  let thump = 0;      // キック直後の円のふくらみ
  let last = performance.now();

  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return { w, h, dpr };
  }

  return {
    /** 音が鳴った。kind：kick / snare / hat / open / chord / lead、v：強さ、midi：メロディの音の高さ */
    hit(kind, v = 1, midi = 60) {
      const now = performance.now() / 1000;
      if (kind === "kick") thump = Math.max(thump, v);
      if (reduce) return;
      if (kind === "lead") dots.push({ angle: ((midi % 24) / 24) * Math.PI * 2 - Math.PI / 2, born: now, v });
      else if (RINGS[kind]) waves.push({ kind, born: now, v });
    },

    draw(playing) {
      const t = performance.now();
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      const now = t / 1000;
      base += ((playing ? 1 : 0) - base) * Math.min(1, dt * (playing ? 4 : 1.5));
      thump *= Math.exp(-dt * 8);
      for (let i = waves.length - 1; i >= 0; i--) if (now - waves[i].born > RINGS[waves[i].kind].life) waves.splice(i, 1);
      for (let i = dots.length - 1; i >= 0; i--) if (now - dots[i].born > 1.2) dots.splice(i, 1);

      const { w, h, dpr } = size();
      g.clearRect(0, 0, w, h);
      if (base < 0.01 && !waves.length && !dots.length) return;
      const cx = w / 2, cy = h / 2;
      const R = w * RINGS.radius;
      g.strokeStyle = g.fillStyle = color;

      // 元の円（キックでわずかにふくらむ）
      g.globalAlpha = RINGS.baseAlpha * base + 0.12 * thump * base;
      g.lineWidth = 1 * dpr;
      g.setLineDash([]);
      g.beginPath();
      g.arc(cx, cy, R * (1 + 0.025 * thump), 0, Math.PI * 2);
      g.stroke();

      // 波紋：広がるほどうすく、細くなる
      for (const wv of waves) {
        const c = RINGS[wv.kind];
        const k = (now - wv.born) / c.life;           // 0〜1
        const e = 1 - Math.pow(1 - k, 3);             // はじめ速く、だんだんゆっくり
        g.globalAlpha = c.alpha * wv.v * (1 - k) * (1 - k);
        g.lineWidth = Math.max(0.3, c.width * (1 - k * 0.7)) * dpr;
        g.setLineDash(c.dash ? c.dash.map((d) => d * dpr) : []);
        g.beginPath();
        g.arc(cx, cy, R * (c.from + (c.to - c.from) * e), 0, Math.PI * 2);
        g.stroke();
      }
      g.setLineDash([]);

      // メロディの点
      for (const d of dots) {
        const k = (now - d.born) / 1.2;
        g.globalAlpha = 0.7 * d.v * (1 - k);
        g.beginPath();
        g.arc(cx + Math.cos(d.angle) * R, cy + Math.sin(d.angle) * R, (2.2 + 2 * (1 - k)) * dpr, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    },
  };
}
