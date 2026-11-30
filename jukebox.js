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
 * - 表の面を見せている写真を選ぶと、表紙の写真と入れ替わる
 *   （それまでの表紙の写真が、円盤のその場所に戻る）。表紙に出ている写真は円盤には入れない。
 * - 開いているあいだ、表紙の写真は少し小さくなって円盤から離れる。
 *
 * マウスのとき（PC）：円盤は画面の左
 * - 普段は写真の端が左の縁から少しのぞくだけ。カーソルを左の縁へ持っていくと開く。
 * - 開いた円盤の上でカーソルを上下に動かすと、その高さの写真が浮き上がる。クリックで表紙に。
 * - カーソルが円盤の上にあるあいだは送りが止まる。スクロールで1枚ずつ送れる。
 *
 * 指のとき・縦向きのスマホ：円盤はいつも写真の枠の下に出ている
 * - 円盤を左右になぞると回る。上へなぞると、いちばん手前の写真が立ったまま浮き上がり、
 *   くるりと起きて指についてくる。そのまま上へ放すと表紙の写真と入れ替わり、
 *   それまでの表紙の写真が上から降りてきて円盤に戻る。
 * - いちばん手前の写真をタップしても入れ替わる。ほかの写真をタップすると、その写真が手前まで送られる。
 *
 * 指のとき・それ以外（横向きのスマホ・タブレット）：丸いボタンで開け閉めする。円盤は左から出る
 * - 開くと送りが止まり、いちばん手前の写真がひとりでに浮き上がる。上下になぞると回る。
 * - 浮き上がった写真をタップすると表紙に。立っている写真をタップすると、その写真が手前まで送られる。
 * 円盤は画面に貼り付けてあるので、表紙の写真を回しても動かない。
 */
import * as THREE from "three";

export const JUKEBOX = {
  count: 64,         // 円盤に並べる写真の枚数（写真が少ないときは同じ写真をくり返して埋める）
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
  idleScale: 0.7,    // 縦向きのスマホ：触れていないときの円盤の大きさ（触れると 1 に広がる）
  idleDepth: 0.9,    // 縦向きのスマホ：触れていないとき、円盤を奥へ下げる距離
  idleAfter: 2.5,    // 縦向きのスマホ：指を離してから、元の小さな円盤に戻るまで（秒）
  pullPx: 80,        // 縦向きのスマホ：上へなぞってこの長さで写真が起きる。60% 以上で放すと表紙と入れ替わる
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

export async function setupJukebox({ scene, camera, stage, controls, pivot, items, loadPrint, getViewDist, getCurrent, onPick }) {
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

  // 表紙に出ている写真は円盤に入れない
  let cover = getCurrent();
  if (cover) load(cover);                  // 入れ替えですぐ円盤に戻せるよう、表紙の写真も先に読んでおく
  const uniq = items.filter((it) => it !== cover).slice(0, JUKEBOX.count);
  const ok = (await Promise.all(uniq.map(load))).map((obj, i) => obj && uniq[i]).filter(Boolean);
  if (!ok.length) return () => {};

  const slots = [];
  const meshes = [];
  for (let k = 0; k < JUKEBOX.count; k++) {
    const item = ok[k % ok.length];
    const obj = await print(item);
    const holder = new THREE.Group();      // 写真の位置と向きはすべて holder で動かす
    holder.rotation.order = "ZYX";         // 先に写真の長い辺を軸に起こし、そのあと円盤の向きに回す
    holder.add(obj);
    wheel.add(holder);
    obj.userData.slot = k;
    slots.push({ holder, obj, item, lift: 0 });
    meshes.push(obj);
  }
  const n = slots.length;
  const step = TAU / n;

  // 写真を入れ替える（表紙と入れ替わったとき）。入ってきた写真は、表を見せた状態から立って戻る
  async function replace(slot, item, drop = 0) {
    const obj = await print(item);
    if (!obj) return;
    slot.holder.remove(slot.obj);
    slot.holder.add(obj);
    const k = slots.indexOf(slot);
    obj.userData.slot = k;
    meshes[k] = obj;
    slot.obj = obj;
    slot.item = item;
    slot.lift = 1;
    slot.drop = drop;                      // 上（表紙の位置）から降りてくる距離
  }

  /* ---------- 状態 ---------- */
  let open = 0;            // 0 = 閉じている、1 = 開いている（なめらかに追いかける）
  let wantOpen = false;
  let angle = 0;           // いまの円盤の角度（1枚ぶん = 1。target を追いかける）
  let target = 0;          // 送り先
  let wait = JUKEBOX.dwell;// 次の1枚へ送るまでの時間
  let selected = null;     // 浮き上がっている（浮き上がる途中の）写真
  let restAt = null;       // マウス：クリックで入れ替えた位置（カーソルが少し動くまで、どの写真も選ばない）
  let resting = false;     // 指：タップで入れ替えた直後（次に回すまで、どの写真も浮き上がらせない）
  let px0 = 0, py0 = 0;    // いまのカーソルの位置（画面の座標）
  let wheelAcc = 0;        // スクロールのたまり
  let onWheel = false;     // カーソルが円盤の上にあるか
  let drag = null;         // 指でなぞっているところ（ボタンで開くとき）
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
  let R = 1, photoW = 1;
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
    return { r, a, on };
  }
  const slotAtAngle = (a) => slots[((Math.round(a / step + angle) % n) + n) % n];
  // その写真を手前まで送る（近いほうの向きで）
  function bringToFront(slot) {
    let d = ((slots.indexOf(slot) - Math.round(target)) % n + n) % n;
    if (d > n / 2) d -= n;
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
    // 指（指で操作する端末ではマウスも同じ扱い）：開いている円盤の上なら、表紙を回す操作に渡さず円盤を回す
    if (open < 0.5 || portrait.matches) return;
    setPointer(e);
    const p = polarAt();
    if (!p || !p.on) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    stage.setPointerCapture?.(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: target, moved: false };
  }, true);

  stage.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    // 縦向きのスマホは左右、それ以外は上下になぞって回す
    const d = portrait.matches ? e.clientX - drag.x : e.clientY - drag.y;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) drag.moved = true;
    if (drag.moved) { target = drag.from + d / JUKEBOX.swipe; resting = false; }
  }, true);

  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved) {
      // タップ：浮き上がった写真なら表紙に、立っている写真ならその写真を手前へ
      setPointer(e);
      if (selected && selected.lift > 0.6 && ray.intersectObject(selected.obj, false).length) {
        resting = true;
        pick(selected);
      } else {
        const p = polarAt();
        if (p && p.on) { bringToFront(slotAtAngle(p.a)); resting = false; }
      }
    }
    target = Math.round(target);
    drag = null;
  };
  stage.addEventListener("pointerup", endDrag, true);
  stage.addEventListener("pointercancel", endDrag, true);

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
   * 見えないスイッチ（<input type="checkbox" switch>）を押したときの手応えを借りる（iOS 18 から） */
  const tapper = document.createElement("label");
  tapper.setAttribute("aria-hidden", "true");
  tapper.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
  tapper.innerHTML = '<input type="checkbox" switch tabindex="-1">';
  document.body.appendChild(tapper);
  function haptic() {
    if (navigator.vibrate) navigator.vibrate(8);
    else tapper.click();
  }

  let g = null;            // なぞっているところ
  let lastTouch = -1e9;    // 最後に円盤に触れた時刻（触れてしばらくは円盤を大きく出しておく）
  let pullPx = 0;          // 上へ引き出している長さ（px）
  let swapDrop = false;    // 次に表紙が替わったら、それまでの表紙の写真を上から降ろす
  const frontSlot = () => slots[((Math.round(target) % n) + n) % n];
  function swap(slot) { swapDrop = true; pick(slot, true); }
  addEventListener("touchstart", (e) => {
    if (!touch || !portrait.matches || e.touches.length !== 1) return;
    if (e.target.closest("a, button, .overlay, .navs")) return;
    if (document.querySelector(".overlay:not([hidden])") || document.body.classList.contains("menu-open")) return;
    const t = e.touches[0];
    setPointer(t);
    // 写真の枠の下から著作権表示の上までなら、どこから触れても円盤の操作にする
    const sr = stage.getBoundingClientRect();
    const fr = footer ? footer.getBoundingClientRect().top : innerHeight;
    if (t.clientY < sr.bottom - 10 || t.clientY > fr) return;
    e.stopPropagation();                   // 引っ張って更新には渡さない
    g = { x: t.clientX, y: t.clientY, from: target, axis: null, tick: Math.round(target), pulled: false };
    lastTouch = performance.now();
    pullPx = 0;
  }, { capture: true, passive: true });
  addEventListener("touchmove", (e) => {
    if (!g) return;
    e.preventDefault();                    // ページはスクロールさせない
    e.stopPropagation();
    const t = e.touches[0];
    const dx = t.clientX - g.x, dy = t.clientY - g.y;
    if (!g.axis && Math.hypot(dx, dy) > 10) {
      // 上へ動かしたら引き出す、それ以外は回す
      g.axis = -dy > Math.abs(dx) ? "y" : "x";
      if (g.axis === "y") target = Math.round(target);
    }
    if (g.axis === "x") {
      target = g.from + dx / JUKEBOX.swipe;
      const k = Math.round(target);
      if (k !== g.tick) { g.tick = k; haptic(); }       // 手前の写真が替わった
    }
    if (g.axis === "y") {
      pullPx = Math.max(0, -dy);
      const ready = pullPx > JUKEBOX.pullPx * 0.6;      // ここで放せば入れ替わる
      if (ready !== g.pulled) { g.pulled = ready; if (ready) haptic(); }
    }
    lastTouch = performance.now();
    wait = JUKEBOX.dwell * 2;
  }, { capture: true, passive: false });
  const endTouch = (e) => {
    if (!g) return;
    e.stopPropagation();
    if (!g.axis) {
      // タップ：いちばん手前の写真なら表紙と入れ替え、ほかの写真ならその写真を手前へ
      const p = polarAt();
      if (p && p.on) {
        const sl = slotAtAngle(p.a);
        if (sl === frontSlot() && Math.abs(target - angle) < 0.3) swap(sl);
        else bringToFront(sl);
      }
    } else if (g.axis === "y" && pullPx > JUKEBOX.pullPx * 0.6) {
      swap(frontSlot());
    }
    target = Math.round(target);
    g = null;
    pullPx = 0;
    lastTouch = performance.now();
    wait = JUKEBOX.dwell * 2;
  };
  addEventListener("touchend", endTouch, { capture: true });
  addEventListener("touchcancel", endTouch, { capture: true });

  /* ---------- 指：開け閉めの丸いボタン ---------- */
  if (touch) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "juke-btn";
    btn.setAttribute("aria-label", "ジュークボックスを開く");
    btn.setAttribute("aria-expanded", "false");
    // 放射状に立った写真の絵（開いているときは × にする）
    btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
      <g class="juke-ico-wheel"><path d="M4 20 4 11M4 20 9.5 13M4 20 12 17.5M4 20 13 20.5M4 20 6.5 11.4"/></g>
      <g class="juke-ico-close"><path d="M6 6 18 18M18 6 6 18"/></g></svg>`;
    btn.addEventListener("pointerdown", (e) => e.stopPropagation());
    btn.addEventListener("click", () => {
      wantOpen = !wantOpen;
      resting = false;
      btn.classList.toggle("is-open", wantOpen);
      btn.setAttribute("aria-expanded", String(wantOpen));
      btn.setAttribute("aria-label", wantOpen ? "ジュークボックスを閉じる" : "ジュークボックスを開く");
    });
    stage.appendChild(btn);                // 縦向きのスマホでは出さない（style.css）
    document.body.classList.add("juke-touch");
  }

  const camLocal = new THREE.Vector3();
  const tmpM = new THREE.Matrix4();

  return function update(dt) {
    const viewDist = getViewDist();
    const halfH = viewDist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const halfW = halfH * camera.aspect;
    const bottom = touch && portrait.matches;       // 縦向きのスマホ：円盤はいつも写真の枠の下

    open += ((wantOpen || bottom ? 1 : 0) - open) * Math.min(1, dt * JUKEBOX.ease);
    // 縦向きのスマホ：触れているあいだ（と離してしばらく）は円盤を大きく、それ以外は小さく奥へ
    const wantActive = bottom && (g || performance.now() - lastTouch < JUKEBOX.idleAfter * 1000) ? 1 : 0;
    active += (wantActive - active) * Math.min(1, dt * JUKEBOX.ease);
    const act = active * active * (3 - 2 * active);
    const shrink = bottom ? JUKEBOX.idleScale + (1 - JUKEBOX.idleScale) * act : 1;
    const depth = bottom ? JUKEBOX.idleDepth * (1 - act) : 0;
    const o = open * open * (3 - 2 * open);

    /* ----- 円盤の置き場所 -----
     * 円盤の中では「いちばん手前の写真」はいつも右向き（角度 0）。
     * 縦向きのスマホでは円盤ごと 90° 回して、いちばん手前を上向きにする。
     *   edge … 円盤の中心がある側の、画面の縁までの距離 */
    const turnZ = bottom ? Math.PI / 2 : 0;
    const edge = bottom ? halfH : halfW;
    R = JUKEBOX.radius * (bottom ? halfW : halfH) * (bottom ? 0.75 + 0.25 * shrink : 1);
    const closedW = Math.min(JUKEBOX.size, halfW * 0.4);
    const openW = bottom ? Math.min(JUKEBOX.openSize, halfW * 0.62) : Math.min(JUKEBOX.openSize, halfW * 0.55);
    photoW = (closedW + (openW - closedW) * o) * shrink;
    // いちばん手前の写真の中心の位置（画面の縁から）
    let frontF;
    if (bottom) frontF = -edge - photoW * 0.5 - halfH * 0.02;     // 写真の先が、写真の枠の下の縁に来る
    else {
      // マウスのときは閉じていても端が少しのぞく。指のときは閉じると隠れる
      const closedF = touch ? -edge - photoW * 0.7 : -edge + photoW * (JUKEBOX.peek - 0.5);
      const openF = -edge + JUKEBOX.margin * edge + photoW * 0.5;
      frontF = closedF + (openF - closedF) * o;
    }
    const c = frontF - R;                                   // 円盤の中心
    wheel.position.set(bottom ? 0 : c, bottom ? c : 0, -viewDist - depth);
    wheel.rotation.set(0, 0, turnZ);
    wheel.visible = o > 0.001 || !touch;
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
      // 縦向きのスマホで入れ替えたときは、それまでの表紙の写真が表紙の位置から降りてくる
      const drop = swapDrop && bottom ? Math.max(0, -(frontF + pullW)) : 0;
      swapDrop = false;
      if (old) for (const s of slots) if (s.item === now) replace(s, old, drop);
    }

    /* ----- どの写真を浮き上がらせるか ----- */
    let want = null;
    onWheel = false;
    if (bottom) {
      // 縦向きのスマホ：上へなぞっているあいだ、いちばん手前の写真
      if (g && g.axis === "y") want = frontSlot();
    } else if (!touch) {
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
    } else if (o > 0.6 && !drag && !resting && Math.abs(target - angle) < 0.08) {
      // 指（ボタンで開くとき）：止まったときにいちばん手前にある写真
      want = slots[((Math.round(target) % n) + n) % n];
    }
    selected = want;
    if (!touch) document.body.style.cursor = selected ? "pointer" : "";

    // 送り：1枚ずつ。マウスはカーソルが円盤の上にあるあいだ、ボタンで開くときは開いているあいだ、
    // 縦向きのスマホはなぞっているあいだ止めておく
    const hold = bottom ? !!g : touch ? o > 0.05 : onWheel;
    if (!hold) {
      wait -= dt;
      if (wait <= 0) { target += 1; wait = JUKEBOX.dwell; }
    }
    angle += (target - angle) * Math.min(1, dt * (drag || g ? 14 : JUKEBOX.turn));

    // 縦向きのスマホで上へなぞっているとき：写真は指の動きに合わせて起き、起きたあとは指についてくる
    const pxToWorld = (2 * halfH) / Math.max(1, stage.clientHeight);
    const follow = Math.max(0, pullPx - JUKEBOX.pullPx) * pxToWorld;

    // 縦向きのスマホ：写真が下の著作権表示にかからないよう、その上の線（円盤の面での高さ）より下は消す
    let floor = -Infinity;
    if (bottom && footer) {
      const sr = stage.getBoundingClientRect(), fr = footer.getBoundingClientRect();
      // 画面の上下（px）→ 円盤の面での高さ。奥へ下げているぶん、遠近で広がる
      floor = (sr.top + sr.height / 2 - fr.top + 6) * pxToWorld * (viewDist + depth) / viewDist;
    }

    // 写真が浮き上がっているあいだ、ほかの写真は少し小さく下がる
    let focus = 0;
    for (const s of slots) focus = Math.max(focus, s.lift);
    for (let i = 0; i < n; i++) {
      const s = slots[i];
      const a = wrap((i - angle) * step);          // 0 = いちばん手前
      const manual = bottom && s === selected;
      if (manual) s.lift = Math.min(1, pullPx / JUKEBOX.pullPx);
      else s.lift += ((s === selected ? 1 : 0) - s.lift) * Math.min(1, dt * JUKEBOX.pickSpeed);
      s.drop = (s.drop || 0) * Math.exp(-dt * 5);
      // 前半で立ったまま手前へ浮き上がり、後半でくるりと起きる（戻るときは逆の順番）
      const up = smooth(0, 0.5, s.lift);
      const face = smooth(0.45, 1, s.lift);
      const back = focus * (1 - s.lift);           // ほかの写真が下がる量
      const r = R + up * pullW - back * JUKEBOX.recede * photoW + (manual ? follow : 0) + s.drop;

      // 写真は放射状に（車輪のスポークのように）立っていて、側面（紙の厚み）だけが見える。
      // 側面だけが見える角度は、カメラから見た向きで決める（画面の端では斜めから見ているため）
      const px = Math.cos(a) * r, py = Math.sin(a) * r, pz = up * rise;
      const vx = camLocal.x - px, vy = camLocal.y - py, vz = camLocal.z - pz;   // 写真からカメラへの向き
      let side = Math.atan2(vz, -Math.sin(a) * vx + Math.cos(a) * vy);
      if (side > Math.PI / 2) side -= Math.PI;
      s.holder.position.set(px, py, pz);
      // 写真の内側の端の高さ（縦向きのスマホでは円盤の角度 0 が上向き）。線に近づくと小さくなって消える
      const fade = bottom ? smooth(floor, floor + photoW * 0.4, c + Math.cos(a) * (r - photoW * 0.5)) : 1;
      s.holder.visible = fade > 0.01;
      // 起きた写真はまっすぐ（画面に対して水平に）なる
      s.holder.rotation.set(side * (1 - face), 0, a * (1 - face) - turnZ * face);
      s.holder.scale.setScalar((photoW / 1.8) * (1 - JUKEBOX.recede * back) * fade);
    }

    // 表紙の写真：開いたら少し小さくして、円盤の写真に重ならないところまで右へずらす
    // （縦向きのスマホでは円盤は写真の枠の外にあるので、表紙の写真はそのまま）
    if (bottom) {
      pivot.scale.setScalar(1);
      pivot.position.x = 0;
      document.body.classList.remove("juke-open");
      document.body.classList.toggle("juke-active", act > 0.5);   // 大きく出ているあいだは ← → を隠す
    } else {
      const coverHalf = 0.9 * JUKEBOX.coverScale;
      const openF = -edge + JUKEBOX.margin * edge + openW * 0.5;
      const wheelRight = openF + openW * (1 + JUKEBOX.pull);
      const shift = Math.max(JUKEBOX.coverShift * halfW, wheelRight + JUKEBOX.coverGap + coverHalf);
      pivot.scale.setScalar(1 - (1 - JUKEBOX.coverScale) * o);
      pivot.position.x = shift * o;
      document.body.classList.toggle("juke-open", o > 0.5);
    }
  };
}
