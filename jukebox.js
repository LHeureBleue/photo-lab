/*
 * 表紙の「ジュークボックス」：写真が円盤に立って並び、ゆっくり送られる
 * ------------------------------------------------------------
 * <body data-jukebox> のページでだけ main.js から呼ばれる（いまは index.html と jukebox.html）。
 *
 * 共通
 * - 画面の外に大きな円盤の中心があり、その外周に写真が放射状にぎっしり立って並ぶ。
 *   写真はいつも側面（紙の厚み）だけを見せていて、円盤は1枚ずつ送られる。
 * - 選ばれた写真は、まず立ったまま手前へ浮き上がり（隣の写真を突き抜けないように）、
 *   それから長い辺を軸にくるりと起きて表の面を見せる。そのあいだ、ほかの写真は少し小さく下がる。
 * - マウスのとき：表の面を見せている写真を選ぶと、表紙の写真と入れ替わる
 *   （それまでの表紙の写真が、円盤のその場所に戻る）。表紙に出ている写真は円盤には入れない。
 * - 開いているあいだ、表紙の写真は少し小さくなって円盤から離れる。
 *
 * マウスのとき（PC）：円盤は画面の左
 * - 普段は写真の端が左の縁から少しのぞくだけ。カーソルを左の縁へ持っていくと開く。
 * - 開いた円盤の上でカーソルを上下に動かすと、その高さの写真が浮き上がる。クリックで表紙に。
 * - カーソルが円盤の上にあるあいだは送りが止まる。スクロールで1枚ずつ送れる。
 *
 * 指のとき（スマホ・タブレット）：円盤はいつも出ている。縦向きは写真の情報の下、横向きは PC と同じ画面の左
 * - 触れていないときは小さく奥に控えている（縦向きは情報と著作権表示のあいだに平たい楕円で、横向きは左の縁に）。
 * - 触れると大きく広がり、なぞると回る（縦向きは左右、横向きは上下）。
 *   いちばん手前（縦向きは上、横向きは右）に来た写真が、そのまま表紙になる。写真が替わるたびに「カチッ」と手応え。
 *   縦向きでは広がっているあいだ情報が少し上へずれ、← → は隠れる。横向きでは表紙の写真は中央のまま。
 * - 写真をタップすると、その写真がいちばん手前まで送られて表紙になる。
 * - 自動では送らない（送るたびに表紙が替わってしまうので）。
 * 円盤は画面に貼り付けてあるので、表紙の写真を回しても動かない。
 */
import * as THREE from "three";

export const JUKEBOX = {
  count: 64,         // 円盤に並ぶ写真の枚数（少ないときは同じ写真をくり返して埋める。
                     //   多いときは、円盤の奥の見えないところを通るたびに次の写真と差し替えながら回す）
  preload: 10,       // 写真が多いとき：円盤に入っている範囲の前後、この枚数ぶん先に読み込んでおく（それより離れた写真はメモリから捨てる）
  size: 0.7,         // 閉じているときの写真の大きさ（表紙の写真は 1.8）
  openSize: 1.5,    // 開いたときの写真の大きさ
  rise: 0.85,        // 選ばれた写真が手前へ浮き上がる高さ（写真の幅に対して）
  pull: 0.6,         // 選ばれた写真が外へ引き出される長さ（写真の幅に対して）
  pickSpeed: 6.2,    // 浮き上がって起きる速さ（大きいほど速い）
  recede: 0.3,      // 写真が選ばれているあいだ、ほかの写真が小さくなる割合
  radius: 1.25,      // 円盤の半径（PC：画面の高さの半分を 1 として／縦向きのスマホ：画面の幅の半分を 1 として）
  peek: 0.3,         // 閉じているとき、写真が画面にのぞく割合（写真の幅に対して。マウスのときだけ）
  margin: 0.04,      // 開いたとき、画面の縁と写真のあいだの余白
  dwell: 2.4,        // 1枚ぶん送ったあと、次へ送るまでの時間（秒）
  turn: 3.2,         // 1枚ぶん送るときの速さ（大きいほど速い）
  swipe: 26,         // 指でなぞって1枚ぶん回るまでの長さ（px）
  idleScale: 0.7,    // 縦向きのスマホ：触れていないときの写真の大きさ（触れると 1 に広がる）
  idleDepth: 0.9,    // 縦向きのスマホ：触れていないとき、円盤を奥へ下げる距離
  idleFlat: 0.3,     // 縦向きのスマホ：触れていないときの円盤のつぶれ具合（縦の半径 ÷ 横の半径。1 で正円）
  coverDelay: 0.12,  // 縦向きのスマホ：なぞっている途中、いちばん上に来た写真がこの秒数とどまったら表紙にする
  infoLift: 48,      // 縦向きのスマホ：円盤が広がっているあいだ、写真の情報を上へずらす量（px。style.css と同じ値に）
  idleAfter: 2.5,    // 縦向きのスマホ：指を離してから、元の小さな円盤に戻るまで（秒）
  coverScale: 0.72,  // 開いたときの表紙の写真の大きさ（PC）
  coverGap: 0.1,     // 開いたとき、円盤の写真と表紙の写真のあいだの余白
  coverShift: 0.34,  // 開いたとき、表紙の写真が右へずれる量（PC。画面の幅の半分を 1 として）
  openZone: 0.14,    // 画面の左から、ここまでカーソルが来たら開く（画面の幅に対する割合）
  closeZone: 0.5,    // ここより右へカーソルが離れたら閉じる
  ease: 4.5,         // 開け閉めの速さ（大きいほど速い）
};

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
const wrap = (a) => ((a % TAU) + TAU * 1.5) % TAU - Math.PI;   // -π〜π にまとめる

export async function setupJukebox({ scene, camera, stage, controls, pivot, items, loadPrint, disposePrint = () => {}, getViewDist, getCurrent, onPick, beatSync = () => false, onTick = () => {} }) {
  const touch = matchMedia("(hover: none)").matches;          // 指で操作する端末か
  const portrait = matchMedia("(max-width: 720px)");          // 縦向きのスマホ（円盤を下から出す）

  const wheel = new THREE.Group();
  camera.add(wheel);                       // カメラにくっつけて、画面に対して固定する
  if (!camera.parent) scene.add(camera);

  // 写真のプリントは1枚につき1回だけ読み込み、2枚目からは複製して使う（形と画像は共有するので軽い）
  const cache = new Map();
  const load = (item) => {
    if (!cache.has(item.id)) cache.set(item.id, loadPrint(item).catch(() => null));
    return cache.get(item.id);
  };
  const taken = new Set();
  const print = async (item) => {
    const obj = await load(item);
    if (!obj) return null;
    if (!taken.has(obj)) { taken.add(obj); return obj; }
    return obj.clone();
  };

  // マウスのときは、表紙に出ている写真は円盤に入れない（選ぶと表紙と入れ替わる）。
  // 指のときは表紙の写真も入れる（縦向きのスマホでは、円盤のいちばん上に来た写真がそのまま表紙になる）
  let cover = getCurrent();
  if (cover) load(cover);                  // 入れ替えですぐ円盤に戻せるよう、表紙の写真も先に読んでおく
  const n = JUKEBOX.count;
  const step = TAU / n;
  const mod = (a, b) => ((a % b) + b) % b;
  // 円盤に並べる写真の一覧（L）。円盤の枚数より多いとき（many）は、円盤を「L の上の窓」として回す：
  // 円盤の i 番目の場所には、L の v 番目（v は i と n の倍数だけ違い、いまの角度にいちばん近いもの）の写真が入る。
  // v が切り替わるのは、その場所が円盤のいちばん奥（画面の外）を通るときなので、差し替えは見えない。
  let L = touch ? items.slice() : items.filter((it) => it !== cover);
  if (touch && cover && !L.includes(cover)) L.unshift(cover);
  const many = L.length > n;
  const vOf = (i, at) => i + n * Math.round((at - i) / n);   // 場所 i に、角度 at のとき入る L の番号
  // 最初の角度：表紙の写真があれば、それをいちばん手前に
  const start = Math.max(0, L.indexOf(cover));
  let ok;
  if (many) {
    ok = L;
    await Promise.all(Array.from({ length: n }, (_, i) => load(L[mod(vOf(i, start), L.length)])));
  } else {
    ok = (await Promise.all(L.map(load))).map((obj, i) => obj && L[i]).filter(Boolean);
    if (!ok.length) return () => {};
  }

  const slots = [];
  const meshes = [];
  for (let k = 0; k < n; k++) {
    const item = many ? L[mod(vOf(k, start), L.length)] : ok[k % ok.length];
    const obj = (await print(item)) || (await print(ok.find((it) => cache.has(it.id)) || item));
    if (!obj) return () => {};
    const holder = new THREE.Group();      // 写真の位置と向きはすべて holder で動かす
    holder.rotation.order = "ZYX";         // 先に写真の長い辺を軸に起こし、そのあと円盤の向きに回す
    holder.add(obj);
    wheel.add(holder);
    obj.userData.slot = k;
    slots.push({ holder, obj, item, lift: 0 });
    meshes.push(obj);
  }
  const panel = document.querySelector(".item-panel");

  // 写真を入れ替える。表紙と入れ替わったとき（flip）は、入ってきた写真が表を見せた状態から立って戻る。
  // 読み込みが終わるまでは前の写真のまま（slot.item は先に替えておき、二重に読み込まないようにする）
  async function replace(slot, item, flip = true) {
    slot.item = item;
    const obj = await print(item);
    if (!obj || slot.item !== item) return;
    slot.holder.remove(slot.obj);
    slot.holder.add(obj);
    const k = slots.indexOf(slot);
    obj.userData.slot = k;
    meshes[k] = obj;
    slot.obj = obj;
    if (flip) slot.lift = touch && portrait.matches ? 0 : 1;
  }
  // 写真が多いとき：円盤の各場所に、いまの角度で入るはずの写真を入れる（奥を通った場所だけ替わる）。
  // あわせて、これから見えてくる写真を先に読み込んでおく
  let preAt = NaN;
  function syncSlots(at) {
    if (!many) return;
    const m = L.length;
    for (let i = 0; i < n; i++) {
      const item = L[mod(vOf(i, at), m)];
      if (slots[i].item !== item) replace(slots[i], item, false);
    }
    const c = Math.round(at);
    if (c !== preAt) {
      preAt = c;
      const r = n / 2 + JUKEBOX.preload;
      for (let v = c - r; v <= c + r; v++) load(L[mod(v, m)]);
      // 遠く離れた写真は、メモリから捨てる（また近づいたら読み直す）。
      // 捨てるのは、どの場所にも入っておらず、先読みの範囲からも外れた写真だけ
      const keep = new Set();
      for (let v = c - r; v <= c + r; v++) keep.add(L[mod(v, m)].id);
      for (const sl of slots) keep.add(sl.item.id);
      if (cover) keep.add(cover.id);
      for (const [id, pr] of cache) {
        if (keep.has(id)) continue;
        cache.delete(id);
        pr.then((obj) => { if (obj) { taken.delete(obj); disposePrint(obj); } });
      }
    }
  }

  /* ---------- 状態 ---------- */
  let open = 0;            // 0 = 閉じている、1 = 開いている（なめらかに追いかける）
  let wantOpen = false;
  // いまの円盤の角度（1枚ぶん = 1。target を追いかける）。表紙の写真があれば、それをいちばん手前に
  let target = many ? start : Math.max(0, slots.findIndex((sl) => sl.item === cover));
  let angle = target;
  let wait = JUKEBOX.dwell;// 次の1枚へ送るまでの時間
  let selected = null;     // 浮き上がっている（浮き上がる途中の）写真
  let restAt = null;       // マウス：クリックで入れ替えた位置（カーソルが少し動くまで、どの写真も選ばない）
  let px0 = 0, py0 = 0;    // いまのカーソルの位置（画面の座標）
  let wheelAcc = 0;        // スクロールのたまり
  let onWheel = false;     // カーソルが円盤の上にあるか
  let active = 0;          // 縦向きのスマホ：円盤が大きく出ている度合い 0〜1
  const footer = document.querySelector(".site-footer");
  const mouse = new THREE.Vector2(-9, -9);
  const setPointer = (e) => {
    mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    px0 = e.clientX; py0 = e.clientY;
  };

  // 円盤の面の上での、画面の点の位置（円盤の中心からの距離と角度）
  const ray = new THREE.Raycaster();
  const inv = new THREE.Matrix4();
  const o3 = new THREE.Vector3(), d3 = new THREE.Vector3();
  let R = 1, photoW = 1, ky = 1;   // ky：円盤の縦横の比（縦向きのスマホで、触れていないときは楕円）
  function polarAt() {
    ray.setFromCamera(mouse, camera);
    inv.copy(wheel.matrixWorld).invert();
    o3.copy(ray.ray.origin).applyMatrix4(inv);
    d3.copy(ray.ray.direction).transformDirection(inv);
    if (Math.abs(d3.z) < 1e-6) return null;
    const t = -o3.z / d3.z;
    const cx = o3.x + d3.x * t, cy = o3.y + d3.y * t;
    const r = Math.hypot(cx, cy), a = Math.atan2(cy, cx);
    const reach = touch && portrait.matches ? 0.55 : 1.5 + JUKEBOX.pull;
    const on = r > R - photoW * 0.6 && r < R + photoW * reach && Math.abs(a) < 1.2;
    return { r, a, on, ea: Math.atan2(cy, cx / ky) };   // ea：楕円の上での角度
  }
  const slotAtAngle = (a) => slots[((Math.round(a / step + angle) % n) + n) % n];
  // その写真を手前まで送る（近いほうの向きで）
  function bringToFront(slot) {
    let d = ((slots.indexOf(slot) - Math.round(target)) % n + n) % n;
    if (d > n / 2) d -= n;
    target = Math.round(target) + d;
  }
  // 写真が多いとき：L の k 番目の写真を手前まで送る（近いほうの向きで）
  function bringToFrontL(k) {
    const m = L.length;
    let d = mod(k - Math.round(target), m);
    if (d > m / 2) d -= m;
    target = Math.round(target) + d;
  }
  function pick(slot, swapIn = false) {
    onPick(slot.item, swapIn);                       // 表紙になる。円盤の側は update の「入れ替え」で処理
    selected = null;
  }

  /* ---------- マウス（PC） ---------- */
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    setPointer(e);
    if (touch) return;
    const x = e.clientX / innerWidth;
    const y = e.clientY / innerHeight;
    // 左上のロゴ・左下のメニューに触るときに開かないよう、縦は真ん中あたりだけ
    if (x < JUKEBOX.openZone && y > 0.2 && y < 0.8) wantOpen = true;
    else if (x > JUKEBOX.closeZone) wantOpen = false;
  });
  if (!touch) {
    document.documentElement.addEventListener("mouseleave", () => { wantOpen = false; mouse.set(-9, -9); });
  }

  let downOn = null, downX = 0, downY = 0;
  stage.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && !touch) {
      // 円盤の写真の上で押したら、表紙を回す操作は止める（クリックで選べるように）
      if (selected) { downOn = selected; downX = e.clientX; downY = e.clientY; controls.enabled = false; }
      return;
    }
    // 指（指で操作する端末ではマウスも同じ扱い）：円盤を触る場所なら、表紙の写真を回す操作には渡さない
    if (touch && inTouchZone(e.clientX, e.clientY, e.target)) e.stopImmediatePropagation();
  }, true);

  addEventListener("pointerup", (e) => {
    if (e.pointerType !== "mouse" || touch) return;
    if (downOn && downOn === selected && downOn.lift > 0.6 &&
        Math.hypot(e.clientX - downX, e.clientY - downY) < 6) {
      restAt = [e.clientX, e.clientY];
      pick(downOn);
    }
    downOn = null;
    controls.enabled = true;
  });

  stage.addEventListener("wheel", (e) => {
    if (!onWheel) return;
    e.preventDefault();
    e.stopImmediatePropagation();           // 表紙の写真の拡大・縮小にはしない
    wheelAcc += e.deltaY;
    while (Math.abs(wheelAcc) >= 60) {      // ひと刻みで1枚ずつ送る
      const d = Math.sign(wheelAcc);
      target += d; wheelAcc -= d * 60;
    }
  }, { capture: true, passive: false });

  /* ---------- 指・縦向きのスマホ：円盤の上をなぞる ----------
   * 円盤は写真の枠の下（文字やボタンの後ろ）にあるので、ページ全体で指の動きを受け取る。
   * ボタンやリンクの上から始めたときは、いつもどおりそちらの操作にする。 */
  /* 触覚フィードバック（写真が1枚ぶん替わるたびに「カチッ」）
   * Android などは振動の命令で。iPhone の Safari には振動の命令がないので、
   * 見えないスイッチ（<input type="checkbox" switch>）を押したときの手応えを借りる（iOS 18 から）。
   * スイッチは画面の外に置くと手応えが出ないことがあるので、左下の隅に透明で置いておく */
  const tapper = document.createElement("label");
  tapper.setAttribute("aria-hidden", "true");
  tapper.style.cssText = "position:fixed;left:0;bottom:0;width:1px;height:1px;overflow:hidden;opacity:.01;pointer-events:none;z-index:-1";
  tapper.innerHTML = '<input type="checkbox" switch tabindex="-1">';
  document.body.appendChild(tapper);
  function haptic() {
    onTick();
    if (navigator.vibrate) navigator.vibrate(8);
    else tapper.click();
  }

  // 円盤を触る場所：縦向きのスマホは写真の枠の下から著作権表示の上まで、横向きは画面の左 4 割
  function inTouchZone(x, y, el) {
    if (el && el.closest && el.closest("a, button, .overlay, .navs")) return false;
    if (document.querySelector(".overlay:not([hidden])") || document.body.classList.contains("menu-open")) return false;
    if (!portrait.matches) return x < innerWidth * 0.4;
    const sr = stage.getBoundingClientRect();
    const fr = footer ? footer.getBoundingClientRect().top : innerHeight;
    return y >= sr.bottom - 10 && y <= fr;
  }

  let g = null;            // なぞっているところ
  let lastTouch = -1e9;    // 最後に円盤に触れた時刻（触れてしばらくは円盤を大きく出しておく）
  let frontIdx = -1, frontSince = 0;   // いまいちばん上にある写真と、そこに来た時刻
  let pickedByWheel = null;            // 円盤を回して表紙にした写真
  const frontSlot = () => slots[((Math.round(target) % n) + n) % n];
  addEventListener("touchstart", (e) => {
    if (!touch || e.touches.length !== 1) return;
    const t = e.touches[0];
    if (!inTouchZone(t.clientX, t.clientY, e.target)) return;
    setPointer(t);
    e.stopPropagation();                   // 引っ張って更新には渡さない
    document.body.classList.add("juke-touched");   // 一度触れたら、見出しの下の小さな文字を消す（縦向きのスマホ）
    g = { x: t.clientX, y: t.clientY, from: target, moved: false, tick: Math.round(target) };
    lastTouch = performance.now();
  }, { capture: true, passive: true });
  addEventListener("touchmove", (e) => {
    if (!g) return;
    e.preventDefault();                    // ページはスクロールさせない
    e.stopPropagation();
    const t = e.touches[0];
    // 縦向きのスマホは左右に、横向きは上下になぞって回す
    const d = portrait.matches ? t.clientX - g.x : t.clientY - g.y;
    if (Math.abs(d) > 8) g.moved = true;
    if (g.moved) {
      // いちばん手前の写真が替わるたびに手応え
      target = g.from + d / JUKEBOX.swipe;
      const k = Math.round(target);
      if (k !== g.tick) { g.tick = k; haptic(); }
    }
    lastTouch = performance.now();
  }, { capture: true, passive: false });
  const endTouch = (e) => {
    if (!g) return;
    e.stopPropagation();
    if (!g.moved) {
      // タップ：その写真をいちばん上まで送る（着いたら表紙になる）
      const p = polarAt();
      if (p && Math.abs(p.ea) < 1.5) { bringToFront(slotAtAngle(p.ea)); haptic(); }
    }
    target = Math.round(target);
    g = null;
    lastTouch = performance.now();
  };
  addEventListener("touchend", endTouch, { capture: true });
  addEventListener("touchcancel", endTouch, { capture: true });

  if (touch) document.body.classList.add("juke-touch");

  const camLocal = new THREE.Vector3();
  const tmpM = new THREE.Matrix4();

  const update = function update(dt) {
    const viewDist = getViewDist();
    const halfH = viewDist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const halfW = halfH * camera.aspect;
    const bottom = touch && portrait.matches;       // 縦向きのスマホ：円盤はいつも写真の枠の下
    const side = touch && !bottom;                  // 横向きのスマホ・タブレット：円盤はいつも画面の左

    open += ((wantOpen || touch ? 1 : 0) - open) * Math.min(1, dt * JUKEBOX.ease);
    // 指のとき：触れているあいだ（と離してしばらく）は円盤を大きく、それ以外は小さく奥へ
    const wantActive = touch && (g || performance.now() - lastTouch < JUKEBOX.idleAfter * 1000) ? 1 : 0;
    active += (wantActive - active) * Math.min(1, dt * JUKEBOX.ease);
    const act = active * active * (3 - 2 * active);
    const depth = touch ? JUKEBOX.idleDepth * (1 - act) : 0;
    ky = bottom ? JUKEBOX.idleFlat + (1 - JUKEBOX.idleFlat) * act : 1;   // 楕円にするのは縦向きのスマホだけ
    const o = open * open * (3 - 2 * open);

    /* ----- 円盤の置き場所 -----
     * 円盤の中では「いちばん手前の写真」はいつも右向き（角度 0）。
     * 縦向きのスマホでは円盤ごと 90° 回して、いちばん手前を上向きにする。
     *   edge … 円盤の中心がある側の、画面の縁までの距離 */
    const turnZ = bottom ? Math.PI / 2 : 0;
    const edge = bottom ? halfH : halfW;
    R = JUKEBOX.radius * (bottom ? halfW : halfH);
    const closedW = Math.min(JUKEBOX.size, halfW * 0.4);
    const openW = bottom ? Math.min(JUKEBOX.openSize, halfW * 0.62) : Math.min(JUKEBOX.openSize, halfW * 0.55);
    photoW = closedW + (openW - closedW) * o;
    const pxToWorld = (2 * halfH) / Math.max(1, stage.clientHeight);
    // いちばん手前の写真の中心の位置（画面の縁から）
    let frontF;
    if (bottom) {
      /* 縦向きのスマホ：写真の枠の下から測る（px）。ページの中での位置なので、スクロールや画面の伸び縮みに左右されない
       *   info … 写真の情報（日付・撮影情報）の下の端　foot … 著作権表示の上の端 */
      const sb = stage.offsetTop + stage.offsetHeight;
      let info = panel ? panel.offsetTop + panel.offsetHeight - sb : 90;
      let foot = footer ? footer.offsetTop - sb : info + 120;
      if (!(info > 0 && foot > info + 30)) { info = 90; foot = 210; }   // 測れなかったときの目安
      const far = (viewDist + depth) / viewDist;                        // 奥へ下げたぶん、遠近で縮む
      // 触れていないとき：情報と著作権表示のあいだに、小さな楕円で収める
      const idleW = Math.min(openW * JUKEBOX.idleScale, (foot - info) * 0.8 * pxToWorld * far);
      const idleF = -halfH * far - ((info + foot) / 2) * pxToWorld * far;
      // 広がったとき：上へずらした情報のすぐ下から
      const actF = -halfH - (info - JUKEBOX.infoLift + 6) * pxToWorld - openW * 0.5;
      photoW = idleW + (openW - idleW) * act;
      frontF = idleF + (actF - idleF) * act;
    } else if (side) {
      // 横向き：触れていないときは左の縁に小さく平たく、触れると PC で開いたときと同じ大きさに
      // 横長で高さが低いので、写真の大きさは画面の高さに合わせる（幅に合わせると円盤に対して長すぎる）
      const far = (viewDist + depth) / viewDist;
      const sideW = Math.min(JUKEBOX.openSize, halfH * 0.5);
      const idleW = sideW * JUKEBOX.idleScale;
      const idleF = (-edge + JUKEBOX.margin * edge) * far + idleW * 0.5;
      const actF = -edge + JUKEBOX.margin * edge + sideW * 0.5;
      photoW = idleW + (sideW - idleW) * act;
      frontF = idleF + (actF - idleF) * act;
    } else {
      // マウスのときは閉じていても端が少しのぞく
      const closedF = -edge + photoW * (JUKEBOX.peek - 0.5);
      const openF = -edge + JUKEBOX.margin * edge + photoW * 0.5;
      frontF = closedF + (openF - closedF) * o;
    }
    const c = frontF - R * ky;                              // 円盤の中心
    wheel.position.set(bottom ? 0 : c, bottom ? c : 0, -viewDist - depth);
    wheel.rotation.set(0, 0, turnZ);
    wheel.visible = true;
    wheel.updateMatrix();
    wheel.updateMatrixWorld();
    camLocal.set(0, 0, 0).applyMatrix4(tmpM.copy(wheel.matrix).invert());   // 円盤から見たカメラの位置

    const rise = JUKEBOX.rise * photoW;           // 手前へ浮き上がる高さ（隣の写真の厚みより高く）
    const pullW = JUKEBOX.pull * photoW;          // 外へ引き出す長さ

    // 表紙の写真が替わったら（クリック・タップ・← → のどれでも）、円盤のその写真をそれまでの表紙の写真と入れ替える
    const now = getCurrent();
    if (now !== cover) {
      const old = cover;
      cover = now;
      if (now) load(now);
      if (many) {
        if (touch) {
          // 指のとき（← → で替えたとき）：その写真をいちばん上まで回す。一覧になければ、いちばん上の写真と差し替える
          if (now && now !== pickedByWheel && frontSlot().item !== now) {
            const k = L.indexOf(now);
            if (k >= 0) bringToFrontL(k);
            else { L[mod(Math.round(target), L.length)] = now; replace(frontSlot(), now); }
          }
        } else if (old) {
          // マウス：選んだ写真のところに、それまでの表紙の写真が入る
          const k = L.indexOf(now);
          if (k >= 0) {
            L[k] = old;
            for (const s of slots) if (s.item === now) replace(s, old);
          }
        }
      } else if (touch) {
        // 指のとき（← → で替えたとき）：その写真をいちばん上まで回す。円盤になければ、いちばん上の写真と差し替える
        // （円盤を回して替えたときは、もういちばん上にあるので何もしない）
        if (now && now !== pickedByWheel && frontSlot().item !== now) {
          let best = null, bd = Infinity;
          for (let i = 0; i < n; i++) {
            if (slots[i].item !== now) continue;
            let d = ((i - Math.round(target)) % n + n) % n;
            if (d > n / 2) d -= n;
            if (Math.abs(d) < bd) { bd = Math.abs(d); best = slots[i]; }
          }
          if (best) bringToFront(best); else replace(frontSlot(), now);
        }
      } else if (old) {
        for (const s of slots) if (s.item === now) replace(s, old);
      }
    }

    /* ----- どの写真を浮き上がらせるか ----- */
    let want = null;
    onWheel = false;
    if (touch) {
      // 指のとき：浮き上がらせない（いちばん手前の写真がそのまま表紙になる）
    } else {
      // マウス：カーソルの高さにある写真
      if (o > 0.6) {
        const p = polarAt();
        onWheel = !!p && p.on;
        if (onWheel) {
          // いま表を見せている写真の上にカーソルがあれば、それを選んだままにする
          if (selected && selected.lift > 0.3 && ray.intersectObject(selected.obj, false).length) want = selected;
          else want = slotAtAngle(p.a);
        }
      }
      // クリックで入れ替えた直後は、カーソルが 40px 動くまでどの写真も選ばない（すぐ隣の写真が飛び出さないように）
      if (restAt && Math.hypot(px0 - restAt[0], py0 - restAt[1]) > 40) restAt = null;
      if (restAt) want = null;
    }
    selected = want;
    if (!touch) document.body.style.cursor = selected ? "pointer" : "";

    // 送り：1枚ずつ。マウスはカーソルが円盤の上にあるあいだ、ボタンで開くときは開いているあいだ、
    // 縦向きのスマホはなぞっているあいだ止めておく
    // （指のときは自動では送らない。送るたびに表紙が替わってしまうので）
    // ビートが鳴っているあいだは、時間ではなく小節の頭で送る（下の update.advance）
    const hold = touch || onWheel;
    if (!hold && !beatSync()) {
      wait -= dt;
      if (wait <= 0) { target += 1; wait = JUKEBOX.dwell; }
    }
    angle += (target - angle) * Math.min(1, dt * (g ? 14 : JUKEBOX.turn));
    syncSlots(angle);

    // 縦向きのスマホ：いちばん上に来た写真を、すぐに表紙にする。
    // なぞっている途中でも、その写真がいちばん上に少し（JUKEBOX.coverDelay 秒）とどまったら替える
    let topIdx = -1;
    if (touch) {
      topIdx = ((Math.round(angle) % n) + n) % n;
      if (topIdx !== frontIdx) { frontIdx = topIdx; frontSince = performance.now(); }
      const f = slots[topIdx];
      const wait = (g ? JUKEBOX.coverDelay : JUKEBOX.coverDelay / 3) * 1000;
      if (f.item !== cover && performance.now() - frontSince > wait) {
        pickedByWheel = f.item;
        onPick(f.item, true);
      }
    }

    // 写真が浮き上がっているあいだ、ほかの写真は少し小さく下がる
    let focus = 0;
    for (const s of slots) focus = Math.max(focus, s.lift);
    for (let i = 0; i < n; i++) {
      const s = slots[i];
      const a = wrap((i - angle) * step);          // 0 = いちばん手前
      s.lift += ((s === selected ? 1 : 0) - s.lift) * Math.min(1, dt * JUKEBOX.pickSpeed);
      // 縦向きのスマホ：いちばん上で表紙になっている写真は、円盤からは消しておく（表紙に出ているので）
      const onCover = touch && s.item === cover && i === topIdx;
      s.hide = (s.hide || 0) + ((onCover ? 1 : 0) - (s.hide || 0)) * Math.min(1, dt * 6);
      // 前半で立ったまま手前へ浮き上がり、後半でくるりと起きる（戻るときは逆の順番）
      const up = smooth(0, 0.5, s.lift);
      const face = smooth(0.45, 1, s.lift);
      const back = focus * (1 - s.lift);           // ほかの写真が下がる量
      const off = up * pullW - back * JUKEBOX.recede * photoW;   // 円盤の縁から外へずらす量

      // 写真は円盤の縁から外向きに（車輪のスポークのように）立っていて、側面（紙の厚み）だけが見える。
      // 楕円のときは、縁に垂直な向き（na）に立てる
      const na = Math.atan2(Math.sin(a), Math.cos(a) / ky);
      const px = Math.cos(a) * R * ky + Math.cos(na) * off, py = Math.sin(a) * R + Math.sin(na) * off, pz = up * rise;
      // 側面だけが見える角度は、カメラから見た向きで決める（画面の端では斜めから見ているため）
      const vx = camLocal.x - px, vy = camLocal.y - py, vz = camLocal.z - pz;   // 写真からカメラへの向き
      let side = Math.atan2(vz, -Math.sin(na) * vx + Math.cos(na) * vy);
      if (side > Math.PI / 2) side -= Math.PI;
      s.holder.position.set(px, py, pz);
      // 起きた写真はまっすぐ（画面に対して水平に）なる
      s.holder.rotation.set(side * (1 - face), 0, na * (1 - face) - turnZ * face);
      s.holder.scale.setScalar((photoW / 1.8) * (1 - JUKEBOX.recede * back) * (1 - s.hide));
      s.holder.visible = s.hide < 0.99;
    }

    // 表紙の写真：開いたら少し小さくして、円盤の写真に重ならないところまで右へずらす
    // （縦向きのスマホでは円盤は写真の枠の外にあるので、表紙の写真はそのまま）
    if (bottom) {
      pivot.scale.setScalar(1);
      pivot.position.x = 0;
      document.body.classList.remove("juke-open");
      document.body.classList.toggle("juke-active", act > 0.5);   // 大きく出ているあいだは ← → を隠す
    } else if (side) {
      // 横向き：表紙の写真は中央のまま（円盤は左の端に収まる大きさにしてある）
      pivot.scale.setScalar(1);
      pivot.position.x = 0;
      document.body.classList.remove("juke-open", "juke-active");
    } else {
      // PC：開いたら少し小さくして右へずらす
      const k = o;
      const coverHalf = 0.9 * JUKEBOX.coverScale;
      const openF = -edge + JUKEBOX.margin * edge + openW * 0.5;
      const wheelRight = openF + openW * (1 + JUKEBOX.pull);
      const shift = Math.max(JUKEBOX.coverShift * halfW, wheelRight + JUKEBOX.coverGap + coverHalf);
      pivot.scale.setScalar(1 - (1 - JUKEBOX.coverScale) * k);
      pivot.position.x = shift * k;
      document.body.classList.toggle("juke-open", k > 0.5);
    }
  };
  // ビートの小節の頭で1枚送る（マウスで、カーソルが円盤の上にないときだけ。指のときは送らない）
  update.advance = () => {
    if (!touch && !onWheel) { target += 1; wait = JUKEBOX.dwell; }
  };
  return update;
}
