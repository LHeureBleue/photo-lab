/*
 * 表紙の「ジュークボックス」：画面の左で写真がゆっくり回る
 * ------------------------------------------------------------
 * <body data-jukebox> のページでだけ main.js から呼ばれる（いまは index.html と jukebox.html）。
 *
 * - 画面の左の外に大きな円盤の中心があり、その外周に写真が放射状にぎっしり立って並ぶ。
 *   写真はいつも側面（紙の厚み）だけを見せていて、円盤は1枚ずつ上から下へ送られる。
 * - 普段は写真の端が左の縁から少しのぞくだけ（表紙の写真の邪魔をしない）。
 * - カーソルを左の縁へ持っていくと円盤がせり出して写真が大きくなり、表紙の写真は少し小さくなって右へずれる。
 * - 開いた円盤の上でカーソルを上下に動かすと、カーソルの高さにある写真が選ばれる。
 *   選ばれた写真は、まず立ったまま手前へ浮き上がり（隣の写真を突き抜けないように）、
 *   それから長い辺を軸にくるりと起きて表の面を見せる。
 * - 表の面を見せている写真をクリックすると、表紙の写真と入れ替わる
 *   （それまでの表紙の写真が、円盤のその場所に戻る）。表紙に出ている写真は円盤には入れない。
 * - カーソルが円盤の上にあるあいだは送りが止まる。スクロールすると1枚ずつ送れる。
 * 円盤は画面に貼り付けてあるので、表紙の写真をドラッグで回しても動かない。
 */
import * as THREE from "three";

export const JUKEBOX = {
  count: 64,         // 円盤に並べる写真の枚数（写真が少ないときは同じ写真をくり返して埋める）
  size: 0.9,         // 閉じているときの写真の大きさ（表紙の写真は 1.8）
  openSize: 1.35,    // 開いたときの写真の大きさ
  rise: 0.85,        // 選ばれた写真が手前へ浮き上がる高さ（写真の幅に対して）
  pull: 0.3,         // 選ばれた写真が外へ引き出される長さ（写真の幅に対して）
  pickSpeed: 3.2,    // 浮き上がって起きる速さ（大きいほど速い）
  radius: 1.45,      // 円盤の半径（画面の高さの半分を 1 として）
  peek: 0.3,         // 閉じているとき、写真が画面にのぞく割合（写真の幅に対して）
  margin: 0.04,      // 開いたとき、画面の左の縁と写真のあいだの余白（画面の幅の半分を 1 として）
  dwell: 2.4,        // 1枚ぶん送ったあと、次へ送るまでの時間（秒）
  turn: 3.2,         // 1枚ぶん送るときの速さ（大きいほど速い）
  coverScale: 0.72,  // 開いたときの表紙の写真の大きさ
  coverGap: 0.1,     // 開いたとき、円盤の写真と表紙の写真のあいだの余白
  coverShift: 0.34,  // 開いたとき、表紙の写真が右へずれる量（画面の幅の半分を 1 として）
  openZone: 0.14,    // 画面の左から、ここまでカーソルが来たら開く（画面の幅に対する割合）
  closeZone: 0.5,    // ここより右へカーソルが離れたら閉じる
  ease: 4.5,         // 開け閉めの速さ（大きいほど速い）
};

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
const wrap = (a) => ((a % TAU) + TAU * 1.5) % TAU - Math.PI;   // -π〜π にまとめる

export async function setupJukebox({ scene, camera, stage, controls, pivot, items, loadPrint, getViewDist, getCurrent, onPick }) {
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
    const holder = new THREE.Group();      // 位置と向きは holder、浮き上がりは obj で動かす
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
  async function replace(slot, item) {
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
  }

  /* ---------- 状態 ---------- */
  let open = 0;            // 0 = 閉じている、1 = 開いている（なめらかに追いかける）
  let wantOpen = false;
  let angle = 0;           // いまの円盤の角度（1枚ぶん = 1。target を追いかける）
  let target = 0;          // 送り先
  let wait = JUKEBOX.dwell;// 次の1枚へ送るまでの時間
  let selected = null;     // カーソルで選ばれている写真
  let restAt = null;       // クリックで入れ替えた位置（カーソルが少し動くまで、どの写真も選ばない）
  let px0 = 0, py0 = 0;    // いまのカーソルの位置（画面の座標）
  let wheelAcc = 0;        // スクロールのたまり
  let onWheel = false;     // カーソルが円盤の上にあるか
  const mouse = new THREE.Vector2(-9, -9);

  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    px0 = e.clientX; py0 = e.clientY;
    const x = e.clientX / innerWidth;
    const y = e.clientY / innerHeight;
    // 左上のロゴ・左下のメニューに触るときに開かないよう、縦は真ん中あたりだけ
    if (x < JUKEBOX.openZone && y > 0.2 && y < 0.8) wantOpen = true;
    else if (x > JUKEBOX.closeZone) wantOpen = false;
  });
  document.documentElement.addEventListener("mouseleave", () => { wantOpen = false; mouse.set(-9, -9); });

  // 円盤の上で押したら、表紙を回す操作は止める（クリックで選べるように）
  let downOn = null, downX = 0, downY = 0;
  stage.addEventListener("pointerdown", (e) => {
    if (selected) { downOn = selected; downX = e.clientX; downY = e.clientY; controls.enabled = false; }
  }, true);
  addEventListener("pointerup", (e) => {
    if (downOn && downOn === selected && downOn.lift > 0.6 &&
        Math.hypot(e.clientX - downX, e.clientY - downY) < 6) {
      restAt = [e.clientX, e.clientY];
      selected = null;
      onPick(downOn.item);                         // 表紙になる。円盤の側は update の「入れ替え」で処理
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

  const ray = new THREE.Raycaster();
  const inv = new THREE.Matrix4();
  const o3 = new THREE.Vector3(), d3 = new THREE.Vector3();

  return function update(dt) {
    const viewDist = getViewDist();
    const halfH = viewDist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const halfW = halfH * camera.aspect;
    const R = JUKEBOX.radius * halfH;

    open += ((wantOpen ? 1 : 0) - open) * Math.min(1, dt * JUKEBOX.ease);
    const o = open * open * (3 - 2 * open);

    // 表紙の写真が替わったら（クリック・← → のどちらでも）、円盤のその写真をそれまでの表紙の写真と入れ替える
    const now = getCurrent();
    if (now !== cover) {
      const old = cover;
      cover = now;
      if (now) load(now);
      if (old) for (const s of slots) if (s.item === now) replace(s, old);
    }

    // 写真の大きさ。開くと大きくなる（画面が狭いときは画面の幅の半分の 40%・55% まで）
    const closedW = Math.min(JUKEBOX.size, halfW * 0.4);
    const openW = Math.min(JUKEBOX.openSize, halfW * 0.55);
    const photoW = closedW + (openW - closedW) * o;
    // 円盤のいちばん右の写真の中心の位置。閉じているときは写真の端だけがのぞき、開くと全部出る
    const closedX = -halfW + photoW * (JUKEBOX.peek - 0.5);
    const openX = -halfW + JUKEBOX.margin * halfW + photoW * 0.5;
    const frontX = closedX + (openX - closedX) * o;
    wheel.position.set(frontX - R, 0, -viewDist);
    wheel.updateMatrixWorld();

    // カーソルの位置を円盤の面の上で求め、その高さ（角度）にある写真を選ぶ
    ray.setFromCamera(mouse, camera);
    inv.copy(wheel.matrixWorld).invert();
    o3.copy(ray.ray.origin).applyMatrix4(inv);
    d3.copy(ray.ray.direction).transformDirection(inv);
    let pick = null;
    onWheel = false;
    if (o > 0.6 && Math.abs(d3.z) > 1e-6) {
      const t = -o3.z / d3.z;
      const cx = o3.x + d3.x * t, cy = o3.y + d3.y * t;
      const r = Math.hypot(cx, cy), ca = Math.atan2(cy, cx);
      onWheel = r > R - photoW * 0.6 && r < R + photoW * (1.5 + JUKEBOX.pull) && Math.abs(ca) < 1.2;
      if (onWheel) {
        // いま表を見せている写真の上にカーソルがあれば、それを選んだままにする
        if (selected && selected.lift > 0.3 && ray.intersectObject(selected.obj, false).length) pick = selected;
        else pick = slots[((Math.round(ca / step + angle) % n) + n) % n];
      }
    }
    // クリックで入れ替えた直後は、カーソルが 40px 動くまでどの写真も選ばない（すぐ隣の写真が飛び出さないように）
    if (restAt && Math.hypot(px0 - restAt[0], py0 - restAt[1]) > 40) restAt = null;
    selected = restAt ? null : pick;
    document.body.style.cursor = selected ? "pointer" : "";

    // 送り：1枚ずつ上から下へ。カーソルが円盤の上にあるあいだは止めておく
    if (!onWheel) {
      wait -= dt;
      if (wait <= 0) { target += 1; wait = JUKEBOX.dwell; }
    }
    angle += (target - angle) * Math.min(1, dt * JUKEBOX.turn);

    const rise = JUKEBOX.rise * photoW;           // 手前へ浮き上がる高さ（隣の写真の厚みより高く）
    const pull = JUKEBOX.pull * 1.8;              // 外へ引き出す長さ（写真の中の座標で。写真の幅 = 1.8）
    for (let i = 0; i < n; i++) {
      const s = slots[i];
      const a = wrap((i - angle) * step);          // 0 = 円盤のいちばん右
      s.lift += ((s === selected ? 1 : 0) - s.lift) * Math.min(1, dt * JUKEBOX.pickSpeed);
      // 前半で立ったまま手前へ浮き上がり、後半でくるりと起きる（戻るときは逆の順番）
      const up = smooth(0, 0.5, s.lift);
      const face = smooth(0.45, 1, s.lift);

      // 写真は放射状に（車輪のスポークのように）立っていて、側面（紙の厚み）だけが見える。
      // 側面だけが見える角度は、カメラから見た向きで決める（画面の端では斜めから見ているため）
      const px = Math.cos(a) * R, py = Math.sin(a) * R, pz = up * rise;
      const vx = -wheel.position.x - px, vy = -py, vz = viewDist - pz;   // 写真からカメラへの向き
      let edge = Math.atan2(vz, -Math.sin(a) * vx + Math.cos(a) * vy);
      if (edge > Math.PI / 2) edge -= Math.PI;
      s.holder.position.set(px, py, pz);
      s.holder.rotation.set(edge * (1 - face), 0, a * (1 - face));
      s.holder.scale.setScalar(photoW / 1.8);
      s.obj.position.set(up * pull, 0, 0);
    }

    // 表紙の写真：開いたら少し小さくして、円盤の写真に重ならないところまで右へずらす
    const coverHalf = 0.9 * JUKEBOX.coverScale;
    const wheelRight = openX + openW * (1 + JUKEBOX.pull);
    const shift = Math.max(JUKEBOX.coverShift * halfW, wheelRight + JUKEBOX.coverGap + coverHalf);
    pivot.scale.setScalar(1 - (1 - JUKEBOX.coverScale) * o);
    pivot.position.x = shift * o;
    document.body.classList.toggle("juke-open", o > 0.5);
  };
}
