/*
 * 表紙の写真からビートを鳴らす（ジュークボックスと組み合わせる）
 * ------------------------------------------------------------
 * <body data-beat> のページでだけ main.js から呼ばれる（いまは index.html と jukebox.html）。
 *
 * - ♪ ボタンで音を出す / 止める。最初は止まっている。
 *   一度出したら覚えておき、次に来たときは最初にどこかを触った時点で鳴り始める
 *   （ブラウザは、触る前に音を出すことを許さないため）。
 * - 曲は4小節：1〜2小節目は写真の上半分、3〜4小節目は下半分を左から右へ読む（beat-nujabes.js の patternD）。
 * - 写真の解析には、円盤でも使っている軽いサムネイルを読む（1枚数ミリ秒）。
 *
 * バックグラウンド再生
 * - 写真ごとに4小節を「つなぎ目のないループの音」に一度だけ書き出し（beat-audio.js の renderLoop）、
 *   ふつうの <audio loop> で鳴らす。画面を消したり別のアプリ・タブに移ったりしても鳴り続ける。
 * - ロック画面や通知に、写真のタイトル（なければ日付）・「宇田写真研究室」・キーとテンポ・写真が出る（Media Session）。
 *   そこから 再生 / 一時停止 / 次・前（＝表紙の写真を替える）ができる。
 * - 鳴っているあいだ、タブの名前の頭に ♪ と写真のタイトルを付ける（PC で別のタブを見ていてもわかる）。
 * - 写真が替わると、次の小節の頭で新しいループに替わる（<audio> を2つ交互に使う）。
 *   バックグラウンドのときは小節を待たずに替える（画面の更新が止まるため）。
 * - frame() を毎フレーム呼ぶと、走査の位置（0〜1）、写真のどちらの半分か、キックの強さが返る。表示に使う。
 */
import { patternD } from "./beat-nujabes.js?v=202612011334";
import { renderLoop } from "./beat-audio.js?v=202612011334";
import { createRings } from "./beat-rings.js?v=202612011334";

const KEY = "beat-on";
const SITE = "宇田写真研究室";
const KEEP = 6;            // 書き出したループを覚えておく写真の数（多いとメモリを使う）
const SETTLE = 250;        // 写真が替わってから書き出しを始めるまで（ミリ秒）。円盤を速く回したとき、通り過ぎる写真は作らない
// 長さゼロの WAV（ボタンを押した瞬間に <audio> を「鳴らしてよい」状態にするため）
const SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export function setupBeat({
  button, rings: ringsCanvas = null, onBar = () => {},
  titleOf = (item) => item.title || item.date, onNext = null, onPrev = null,
}) {
  const rings = ringsCanvas ? createRings(ringsCanvas) : null;   // 右下の、波紋が広がる円
  const els = [new Audio(), new Audio()];
  for (const el of els) { el.loop = true; el.preload = "auto"; el.playsInline = true; el.setAttribute("playsinline", ""); }
  const cache = new Map();   // id → Promise<{ p, url, duration }>
  let want = null;           // 表紙に出ている写真
  let ready = null;          // want のループ（書き出し済み）
  let cur = null;            // いま鳴っている { el, item, p, url, duration }
  let pending = null;        // 次の小節の頭で替えるもの（{ el, ...ready, bar }）
  let on = false;
  let unlocked = false;
  let lastStep = -1;
  const baseTitle = document.title;

  // --- ループを用意する（写真ごとに1回だけ）---
  const loopFor = (item) => {
    if (!cache.has(item.id)) {
      cache.set(item.id, loadImage(item.thumb || item.image).then(async (img) => {
        const p = patternD(img);
        const { blob, duration } = await renderLoop(p);
        return { p, url: URL.createObjectURL(blob), duration };
      }));
      // 古いものから捨てる（鳴っている・替える予定のものは残す）
      while (cache.size > KEEP) {
        const [id, pr] = cache.entries().next().value;
        if (id === cur?.item.id || id === want?.id) { cache.delete(id); cache.set(id, pr); break; }
        cache.delete(id);
        pr.then((r) => URL.revokeObjectURL(r.url)).catch(() => {});
      }
    }
    return cache.get(item.id);
  };

  async function setItem(item) {
    want = item;
    if (on) setMeta(item, null);
    await new Promise((r) => setTimeout(r, SETTLE));
    if (want !== item || !on) return;   // 音を出していないあいだは作らない（♪ を押したときに作る）
    const r = await loopFor(item).catch(() => null);
    if (!r || want !== item) return;   // 作っているあいだに次の写真へ替わっていたら使わない
    ready = { item, ...r };
    button.title = `${r.p.keyLabel} / ${r.p.bpm} BPM`;
    if (on) { setMeta(item, r.p); queue(ready); }
  }

  // --- 鳴らす・替える ---
  function other() { return cur && cur.el === els[0] ? els[1] : els[0]; }

  async function startWith(r) {
    const el = other();
    el.src = r.url;
    el.currentTime = 0;
    cur = { el, ...r };
    pending = null;
    try { await el.play(); } catch { return; }
    for (const x of els) if (x !== el) x.pause();
    setState(true);
  }

  function queue(r) {
    if (!cur || cur.el.paused) { startWith(r); return; }
    if (cur.item === r.item) return;
    const el = other();
    el.src = r.url;            // 先に読み込んでおき、小節の頭ですぐ鳴らせるようにする
    el.load();
    const sd = 60 / cur.p.bpm / 4;
    pending = { ...r, el, bar: Math.floor(cur.el.currentTime / (16 * sd)) };
    if (stalled()) swap();
  }

  function swap() {
    if (!pending) return;
    const prev = cur.el;
    const { el } = pending;
    el.currentTime = 0;
    el.play().then(() => prev.pause()).catch(() => {});
    cur = { ...pending };
    pending = null;
    setState(true);
  }
  // バックグラウンドでは画面の更新（frame）が止まるので、音の進みの知らせで替える
  // （document.hidden にならなくても、画面の更新が 0.5 秒以上止まっていたら同じように替える）
  let lastFrameAt = 0;
  const stalled = () => document.hidden || performance.now() - lastFrameAt > 500;
  for (const el of els) el.addEventListener("timeupdate", () => { if (pending && el === cur?.el && stalled()) swap(); });

  function unlock() {
    // ボタンを押した瞬間（ここだけはブラウザが音を許す）に、2つの <audio> を一度鳴らしておく
    if (unlocked) return;
    unlocked = true;
    for (const el of els) { el.src = SILENT; el.play().catch(() => {}); }
  }

  function setState(playing) {
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = playing ? "playing" : "paused";
    document.title = playing && cur ? `♪ ${titleOf(cur.item)} – ${SITE}` : baseTitle;
  }

  function setMeta(item, p) {
    if (!("mediaSession" in navigator) || !window.MediaMetadata) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: titleOf(item),
      artist: SITE,
      album: p ? `${p.keyLabel} · ${p.bpm} BPM` : "Daily Photo",
      artwork: [{ src: new URL(item.thumb || item.image, location.href).href }],
    });
  }

  function show(state) {
    button.classList.toggle("on", state);
    button.setAttribute("aria-pressed", String(state));
    button.setAttribute("aria-label", state ? "音を止める" : "写真の音を鳴らす");
  }

  async function setOn(v) {
    on = v;
    try { localStorage.setItem(KEY, v ? "1" : "0"); } catch {}
    show(v);
    if (v) {
      unlock();
      if (want) setMeta(want, ready?.item === want ? ready.p : null);
      if (cur && cur.item === want) { try { await cur.el.play(); setState(true); } catch {} return; }
      const r = ready?.item === want && ready.url ? ready : want ? { item: want, ...(await loopFor(want).catch(() => null)) } : null;
      if (r?.p) button.title = `${r.p.keyLabel} / ${r.p.bpm} BPM`;
      if (on && r?.url) { setMeta(r.item, r.p); await startWith(r); }
    } else {
      pending = null;
      for (const el of els) el.pause();
      setState(false);
    }
  }

  button.addEventListener("click", (e) => { e.stopPropagation(); setOn(!on); });

  // ロック画面・通知の操作
  if ("mediaSession" in navigator) {
    const ms = navigator.mediaSession;
    const act = (name, fn) => { try { ms.setActionHandler(name, fn); } catch {} };
    act("play", () => setOn(true));
    act("pause", () => setOn(false));
    act("stop", () => setOn(false));
    if (onNext) act("nexttrack", () => onNext());
    if (onPrev) act("previoustrack", () => onPrev());
  }

  // 前に音を出していた人：最初に触ったときに鳴らし始める
  let remembered = false;
  try { remembered = localStorage.getItem(KEY) === "1"; } catch {}
  if (remembered) {
    show(true);
    const first = (e) => {
      removeEventListener("pointerdown", first, true);
      removeEventListener("keydown", first, true);
      if (e.target === button || button.contains(e.target)) return; // ♪ を押したならボタンの処理に任せる
      setOn(true);
    };
    addEventListener("pointerdown", first, true);
    addEventListener("keydown", first, true);
  }

  // 小さなクリック音（ジュークボックスを指で回したときの「カチッ」）
  let clickCtx = null;
  function click() {
    if (!on || !cur) return;
    try {
      clickCtx ||= new (window.AudioContext || window.webkitAudioContext)();
      const c = clickCtx, t = c.currentTime;
      const b = c.createBuffer(1, Math.floor(c.sampleRate * 0.03), c.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
      const src = c.createBufferSource(); src.buffer = b;
      const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 6800;
      const g = c.createGain(); g.gain.value = 0.12;
      src.connect(hp).connect(g).connect(c.destination);
      src.start(t);
    } catch {}
  }

  return {
    setItem,
    get playing() { return !!cur && !cur.el.paused; },
    /** 毎フレーム：{ scan: 走査の位置 0〜1（鳴っていなければ -1）, half: 0＝上半分 / 1＝下半分 / -1＝写真全体,
     *               kick: この列でキックが鳴ったらその強さ } */
    frame() {
      lastFrameAt = performance.now();
      const playing = !!cur && !cur.el.paused && cur.el.currentTime > 0;
      rings?.draw(playing);
      if (!playing) { lastStep = -1; return { scan: -1, half: -1, kick: 0 }; }
      const p = cur.p;
      const sd = 60 / p.bpm / 4;
      const t = cur.el.currentTime;
      // 次の小節の頭になったら、替える予定のループへ
      if (pending && Math.floor(t / (16 * sd)) !== pending.bar) { swap(); return this.frame(); }
      const pos = t / sd;
      const step = Math.floor(pos) % p.steps, frac = pos - Math.floor(pos);
      let kick = 0;
      if (step !== lastStep) {
        lastStep = step;
        const T = p.tracks;
        kick = T.kick[step] || 0;
        if (step % 16 === 0) onBar(p);
        if (rings) {
          if (kick) rings.hit("kick", kick);
          if (T.snare[step]) rings.hit("snare", T.snare[step]);
          if (T.hat[step]) rings.hit("hat", T.hat[step]);
          if (T.open[step]) rings.hit("open", T.open[step]);
          if (T.chord[step]) rings.hit("chord", T.chord[step].vel);
          if (T.lead[step]) rings.hit("lead", T.lead[step].vel, T.lead[step].midi);
          if (T.horn?.[step]) rings.hit("lead", T.horn[step].vel, T.horn[step].midi);
        }
      }
      if (p.layout === "halves") {
        const n = p.steps / 2;
        return { scan: ((step % n) + frac) / n, half: Math.floor(step / n), kick };
      }
      return { scan: (step + frac) / p.steps, half: -1, kick };
    },
    click,
  };
}
