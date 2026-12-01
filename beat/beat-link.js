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
 * - 写真ごとに4小節を「つなぎ目のないループの音」に一度だけ書き出す（beat-audio.js の renderLoop）。
 *
 * 鳴らし方（2つを使い分ける）
 * - 画面を見ているあいだ：Web Audio でループの音をすき間なくくり返す。
 *   写真が替わったら、次の小節の頭で、新しい曲の「同じ小節」から続ける（3小節目の途中なら、次は新しい曲の4小節目から）。
 * - バックグラウンド（画面を消す・別のタブやアプリ）：ふつうの <audio> が引き継ぐ。
 *   <audio> は画面を見ているあいだも音を消して同じ位置で鳴らし続けていて、隠れた瞬間に音を出す。
 *   戻ってきたら、また Web Audio に戻す。
 *   <audio> はファイルの終わりで巻き戻すとき一瞬すき間ができるので、ループを3回つなげた長いファイルにしてある
 *   （すき間はバックグラウンドのあいだ、約30秒に1回だけ）。
 * - ロック画面や通知に、写真のタイトル（なければ日付）・「宇田写真研究室」・キーとテンポ・写真が出る（Media Session）。
 *   そこから 再生 / 一時停止 / 次・前（＝表紙の写真を替える）ができる。
 * - 鳴っているあいだ、タブの名前の頭に ♪ と写真のタイトルを付ける。
 * - frame() を毎フレーム呼ぶと、走査の位置（0〜1）、写真のどちらの半分か、キックの強さが返る。表示に使う。
 */
import { patternD } from "./beat-nujabes.js?v=202612011357";
import { renderLoop } from "./beat-audio.js?v=202612011357";
import { createRings } from "./beat-rings.js?v=202612011357";

const KEY = "beat-on";
const SITE = "宇田写真研究室";
const KEEP = 4;            // 書き出したループを覚えておく写真の数（1枚 約7MB）
const SETTLE = 250;        // 写真が替わってから書き出しを始めるまで（ミリ秒）。円盤を速く回したとき、通り過ぎる写真は作らない
// 長さゼロの WAV（ボタンを押した瞬間に <audio> を「鳴らしてよい」状態にするため）
const SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";

const barDurOf = (p) => (60 / p.bpm / 4) * 16;
// Web Audio と <audio> を受け渡すときの重ね時間（秒）。いきなり切ると「ジジッ」と鳴るので、短く重ねてつなぐ
const XFADE = 0.03;
// 音を消して鳴らしている <audio> のずれが、これ以内なら位置を動かさない（動かすと一瞬とぎれる）
const DRIFT_OK = 0.03;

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
  const el = new Audio();
  el.loop = true; el.preload = "auto"; el.playsInline = true; el.setAttribute("playsinline", "");

  let ctx = null, out = null;     // Web Audio
  const cache = new Map();        // id → Promise<{ p, url, buffer, duration }>
  let want = null;                // 表紙に出ている写真
  let cur = null;                 // いま鳴っている { item, p, url, buffer, duration, src, start, offset }
  let pending = null;             // 小節の頭で替わる予定（Web Audio で予約済み）{ ...同上, when }
  let mode = "web";               // 音を出している側："web"（画面を見ているあいだ）/ "el"（バックグラウンド）
  let on = false, unlocked = false, lastStep = -1, lastFrameAt = 0;
  const baseTitle = document.title;

  // --- ループを用意する（写真ごとに1回だけ）---
  const loopFor = (item) => {
    if (!cache.has(item.id)) {
      cache.set(item.id, loadImage(item.thumb || item.image).then(async (img) => {
        const p = patternD(img);
        const { blob, buffer, duration } = await renderLoop(p);
        return { item, p, url: URL.createObjectURL(blob), buffer, duration };
      }));
      while (cache.size > KEEP) {      // 古いものから捨てる（鳴っている・替える予定のものは残す）
        const [id, pr] = cache.entries().next().value;
        cache.delete(id);
        if (id === cur?.item.id || id === pending?.item.id || id === want?.id) { cache.set(id, pr); break; }
        pr.then((r) => URL.revokeObjectURL(r.url)).catch(() => {});
      }
    }
    return cache.get(item.id);
  };

  // 予約していた入れ替えの時刻を過ぎていたら、新しい曲をいまの曲にする
  function applyPending() {
    if (pending && mode === "web" && ctx.currentTime >= pending.when) {
      cur = pending;
      pending = null;
      setState(true);
      syncEl();                 // 音を消している <audio> も新しい曲・新しい位置へ
    }
  }

  // --- いまの位置（ループの頭からの秒）---
  function posOf(rec, at) {
    return (((rec.offset + (at - rec.start)) % rec.duration) + rec.duration) % rec.duration;
  }
  function position() {
    if (!cur) return 0;
    if (mode === "el") return el.currentTime % cur.duration;
    return posOf(cur, ctx.currentTime);
  }

  // --- Web Audio で鳴らす ---
  function startSource(rec, when, offset) {
    const s = ctx.createBufferSource();
    s.buffer = rec.buffer;
    s.loop = true;
    s.connect(out);
    s.start(when, ((offset % rec.duration) + rec.duration) % rec.duration);
    return { ...rec, src: s, start: when, offset };
  }
  function stopWeb() {
    for (const r of [cur, pending]) { try { r?.src?.stop(); } catch {} if (r) r.src = null; }
  }

  // --- <audio>（バックグラウンド用）を、いまの曲・いまの位置に合わせる ---
  // pos を省くと、読み込みが終わって鳴らし始める「その時点」の位置に合わせる（読み込み待ちのぶん遅れないように）
  function syncEl(pos = null) {
    if (!cur) return;
    const go = () => { try { el.currentTime = pos ?? position() + 0.015; } catch {} el.play().catch(() => {}); };
    if (el.dataset.url !== cur.url) {
      el.dataset.url = cur.url;
      el.src = cur.url;
      el.addEventListener("loadedmetadata", go, { once: true });
      el.load();
    } else go();
  }

  // <audio> と Web Audio の位置の差（秒。ループの中で近いほうを向く。<audio> が進んでいればプラス）
  function drift(webPos) {
    const d = cur.duration;
    let x = (el.currentTime % d) - webPos;
    if (x > d / 2) x -= d;
    if (x < -d / 2) x += d;
    return x;
  }

  // 画面から隠れる → <audio> が音を出す
  // ずれが小さければ位置は動かさずに音を出すだけ。Web Audio は少し重ねてから小さくして止める（いきなり切らない）
  function toEl() {
    if (mode === "el" || !cur) return;
    applyPending();
    const pos = position();
    mode = "el";
    el.playbackRate = 1;
    if (el.dataset.url !== cur.url || el.paused || Math.abs(drift(pos)) > DRIFT_OK) syncEl(pos);
    el.muted = false;
    const now = ctx.currentTime;
    out.gain.cancelScheduledValues(now);
    out.gain.setValueAtTime(out.gain.value, now);
    out.gain.linearRampToValueAtTime(0, now + XFADE);
    for (const r of [cur, pending]) { try { r?.src?.stop(now + XFADE + 0.01); } catch {} if (r) r.src = null; }
    pending = null;
  }
  // 画面に戻る → Web Audio に戻す（すき間なく鳴らせるほう）
  // Web Audio を <audio> と同じ位置で鳴らし始めて少しずつ大きくし、重なったところで <audio> の音を消す
  async function toWeb() {
    if (mode === "web" || !cur || !on) return;
    try { await ctx.resume(); } catch {}
    if (ctx.state !== "running" || mode === "web") return;   // まだ戻せないときは <audio> のまま
    const lead = 0.05;
    const when = ctx.currentTime + lead;
    out.gain.cancelScheduledValues(ctx.currentTime);
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.gain.setValueAtTime(0, when);
    out.gain.linearRampToValueAtTime(1, when + XFADE);
    cur = startSource(cur, when, el.currentTime + lead);
    mode = "web";
    setTimeout(() => { if (mode === "web") el.muted = true; }, (lead + XFADE) * 1000);
  }

  // 画面を見ているあいだ、音を消している <audio> を Web Audio にそっと合わせ続ける
  // （位置を飛ばすのではなく、再生の速さをほんの少し変えて追いつかせる。大きくずれたときだけ位置を合わせる）
  let lastNudge = 0;
  function keepInSync() {
    if (mode !== "web" || !cur?.src || el.paused || !el.muted || el.dataset.url !== cur.url) return;
    const now = performance.now();
    if (now - lastNudge < 500) return;
    lastNudge = now;
    const x = drift(posOf(cur, ctx.currentTime));
    if (Math.abs(x) > 0.25) { el.playbackRate = 1; syncEl(); return; }
    // 音を消しているので、速さを変えても聞こえない。ずれの大きさに合わせて 0.5 秒ほどで追いつく速さにする
    el.playbackRate = Math.abs(x) < 0.005 ? 1 : Math.max(0.9, Math.min(1.1, 1 - x * 2));
  }
  document.addEventListener("visibilitychange", () => { if (!on) return; document.hidden ? toEl() : toWeb(); });
  // iPhone は戻ったときに Web Audio を自分では再開できないことがあるので、触ったときにもう一度試す
  addEventListener("pointerdown", () => { if (on && mode === "el" && !document.hidden) toWeb(); }, true);

  // --- 写真が替わったとき ---
  async function setItem(item) {
    want = item;
    if (on) setMeta(item, null);
    await new Promise((r) => setTimeout(r, SETTLE));
    if (want !== item || !on) return;   // 音を出していないあいだは作らない（♪ を押したときに作る）
    const r = await loopFor(item).catch(() => null);
    if (!r || want !== item || !on) return;
    button.title = `${r.p.keyLabel} / ${r.p.bpm} BPM`;
    setMeta(item, r.p);
    if (!cur) { begin(r); return; }
    if (cur.item === item && !pending) return;
    switchTo(r);
  }

  // 新しい曲へ：いまの曲の次の小節の頭で、新しい曲の同じ小節から続ける
  function switchTo(r) {
    applyPending();
    const pos = position();
    const bd = barDurOf(cur.p), nd = barDurOf(r.p);
    const bars = cur.p.steps / 16;
    if (mode === "el") {
      // バックグラウンド：すぐ替える（小節の中の位置もそのまま、新しいテンポに合わせて）
      const k = Math.floor(pos / bd);
      const npos = (k % (r.p.steps / 16)) * nd + (pos - k * bd) * (nd / bd);
      cur = { ...r, src: null, start: 0, offset: 0 };
      pending = null;
      syncEl(npos);
      setState(true);
      return;
    }
    // 画面を見ているとき：小節の頭ぴったりで入れ替える（Web Audio の時刻で予約）
    try { pending?.src?.stop(); } catch {}
    const now = ctx.currentTime;
    const k = Math.floor(pos / bd);
    let when = now + (bd - (pos - k * bd));
    if (when - now < 0.03) when += bd;
    const nextBar = (k + 1 + (when - now > bd ? 1 : 0)) % bars;
    pending = startSource(r, when, (nextBar % (r.p.steps / 16)) * nd);
    pending.when = when;
    try { cur.src?.stop(when); } catch {}
  }

  // 最初の1曲
  function begin(r) {
    if (document.hidden || ctx.state !== "running") {   // 見ていない・Web Audio がまだ動かせないときは <audio> で
      cur = { ...r, src: null, start: 0, offset: 0 };
      mode = "el";
      el.muted = false;
      syncEl(0);
    } else {
      mode = "web";
      out.gain.cancelScheduledValues(ctx.currentTime);
      out.gain.setValueAtTime(1, ctx.currentTime);   // バックグラウンドへの受け渡しで 0 にしたままのことがあるので戻す
      el.playbackRate = 1;
      cur = startSource(r, ctx.currentTime + 0.05, 0);
      el.muted = true;                 // <audio> は音を消して、同じ位置で鳴らし続けておく（バックグラウンドへの引き継ぎ用）
      syncEl();                        // 読み込みが終わった時点の位置に合わせる
    }
    setState(true);
  }

  function unlock() {
    // ボタンを押した瞬間（ここだけはブラウザが音を許す）に、Web Audio と <audio> を鳴らせる状態にしておく
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      out = ctx.createGain();
      out.connect(ctx.destination);
    }
    // iPhone（iOS 17 から）：音楽を鳴らすページだと伝えて、止められにくくする
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
    ctx.resume().catch(() => {});
    if (!unlocked) {
      unlocked = true;
      el.src = SILENT;
      el.play().catch(() => {});
    }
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
      if (!want) return;
      setMeta(want, null);
      const r = await loopFor(want).catch(() => null);
      if (!on || !r) return;
      button.title = `${r.p.keyLabel} / ${r.p.bpm} BPM`;
      setMeta(r.item, r.p);
      cur = null; pending = null;
      begin(r);
    } else {
      stopWeb();
      pending = null;
      cur = null;
      el.pause();
      mode = "web";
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
  function click() {
    if (!on || !cur || !ctx || mode !== "web") return;
    try {
      const t = ctx.currentTime;
      const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.03), ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
      const src = ctx.createBufferSource(); src.buffer = b;
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 6800;
      const g = ctx.createGain(); g.gain.value = 0.12;
      src.connect(hp).connect(g).connect(ctx.destination);
      src.start(t);
    } catch {}
  }

  return {
    setItem,
    get playing() { return on && !!cur; },
    /** 毎フレーム：{ scan: 走査の位置 0〜1（鳴っていなければ -1）, half: 0＝上半分 / 1＝下半分 / -1＝写真全体,
     *               kick: この列でキックが鳴ったらその強さ } */
    frame() {
      lastFrameAt = performance.now();
      applyPending();             // 予約していた入れ替えの時刻になったら、表示も新しい曲へ
      keepInSync();
      const playing = on && !!cur && (mode === "el" ? !el.paused : !!cur.src);
      rings?.draw(playing);
      if (!playing) { lastStep = -1; return { scan: -1, half: -1, kick: 0 }; }
      const p = cur.p;
      const sd = 60 / p.bpm / 4;
      const pos = Math.max(0, position()) / sd;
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
    /** 確認用：いまの状態（どちらで鳴っているか、どの写真か、ループの中の位置・小節、予約中の入れ替え） */
    status() {
      const pos = cur ? position() : 0;
      return {
        on, mode, ctx: ctx?.state, item: cur?.item.id, bpm: cur?.p.bpm, pos,
        bar: cur ? Math.floor(pos / barDurOf(cur.p)) : -1,
        pending: pending ? { item: pending.item.id, in: pending.when - ctx.currentTime, startBar: Math.round(pending.offset / barDurOf(pending.p)) } : null,
        elMuted: el.muted, elPaused: el.paused, elPos: el.currentTime,
      };
    },
  };
}
