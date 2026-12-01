/*
 * 表紙の写真からビートを鳴らす（ジュークボックスと組み合わせる）
 * ------------------------------------------------------------
 * <body data-beat> のページでだけ main.js から呼ばれる（いまは jukebox.html だけ）。
 *
 * - ♪ ボタンで音を出す / 止める。最初は止まっている。
 *   一度出したら覚えておき、次に来たときは最初にどこかを触った時点で鳴り始める
 *   （ブラウザは、触る前に音を出すことを許さないため）。
 * - 表紙の写真が替わると、その写真のビートに替わる。替わるのは次の小節の頭（リズムが途切れない）。
 * - 写真の解析には、円盤でも使っている軽いサムネイルを読む（1枚数ミリ秒）。
 * - 曲は4小節：1〜2小節目は写真の上半分、3〜4小節目は下半分を左から右へ読む（beat-nujabes.js の patternD）。
 * - frame() を毎フレーム呼ぶと、走査の位置（0〜1）、写真のどちらの半分か、キックの強さが返る。表示に使う。
 */
import { patternD } from "./beat-nujabes.js?v=202612011226";
import { BeatPlayer } from "./beat-audio.js?v=202612011226";
import { createRings } from "./beat-rings.js?v=202612011226";

const KEY = "beat-on";

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export function setupBeat({ button, rings: ringsCanvas = null, onBar = () => {} }) {
  const player = new BeatPlayer();
  const rings = ringsCanvas ? createRings(ringsCanvas) : null;   // 右下の、波紋が広がる円
  const cache = new Map();
  let want = null;        // 表紙に出ている写真
  let on = false;
  let lastStep = -1;

  const patternFor = (item) => {
    if (!cache.has(item.id)) {
      cache.set(item.id, loadImage(item.thumb || item.image).then((img) => patternD(img)));
    }
    return cache.get(item.id);
  };

  async function setItem(item) {
    want = item;
    const p = await patternFor(item).catch(() => null);
    if (!p || want !== item) return;   // 読み込んでいるあいだに次の写真へ替わっていたら捨てる
    player.setPattern(p, { atBar: true });
    button.title = `${p.keyLabel} / ${p.bpm} BPM`;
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
      if (!player.pattern && want) await setItem(want);
      await player.start();
    } else {
      player.stop();
    }
  }

  button.addEventListener("click", (e) => { e.stopPropagation(); setOn(!on); });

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

  return {
    setItem,
    get playing() { return player.playing; },
    /** 毎フレーム：{ scan: 走査の位置 0〜1（鳴っていなければ -1）, half: 0＝上半分 / 1＝下半分 / -1＝写真全体,
     *               kick: この列でキックが鳴ったらその強さ } */
    frame() {
      const pos = player.position();
      rings?.draw(!!pos);
      if (!pos) { lastStep = -1; return { scan: -1, half: -1, kick: 0 }; }
      let kick = 0;
      if (pos.step !== lastStep) {
        lastStep = pos.step;
        const T = pos.p.tracks, i = pos.step, m = player.mute;
        kick = m.kick ? 0 : T.kick[i] || 0;
        if (pos.step % 16 === 0) onBar(pos.p);
        if (rings) {
          if (kick) rings.hit("kick", kick);
          if (T.snare[i] && !m.snare) rings.hit("snare", T.snare[i]);
          if (T.hat[i] && !m.hat) rings.hit("hat", T.hat[i]);
          if (T.open[i] && !m.open) rings.hit("open", T.open[i]);
          if (T.chord[i] && !m.chord) rings.hit("chord", T.chord[i].vel);
          if (T.lead[i] && !m.lead) rings.hit("lead", T.lead[i].vel, T.lead[i].midi);
          if (T.horn?.[i] && !m.horn) rings.hit("lead", T.horn[i].vel, T.horn[i].midi);
        }
      }
      if (pos.p.layout === "halves") {
        const n = pos.p.steps / 2;
        return { scan: ((pos.step % n) + pos.frac) / n, half: Math.floor(pos.step / n), kick };
      }
      return { scan: (pos.step + pos.frac) / pos.p.steps, half: -1, kick };
    },
    click() { player.click(); },
  };
}
