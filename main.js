/*
 * 表紙：「今日」の写真を、印刷した写真のように3Dで1枚ずつ見せる
 *   写真データは data/diary.js（新しい順）。← → で前後の写真へ。
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { setupPhotoScene, createPhotoPrint, disposePrint } from "./photo3d.js?v=202612011346";

const ITEMS = (window.DIARY || []).slice().sort((a, b) =>
  a.date === b.date ? 0 : (a.date < b.date ? 1 : -1));  // 同じ日は diary.js の並び順のまま
// 表紙で3D表示する写真と順番。data/cover.js で選んであればその写真だけをその順に、
// 何も選んでいなければすべての写真を新しい順に（管理アプリの ★ で選ぶ）
const byId = new Map(ITEMS.map((it) => [it.id, it]));
const PICKED = (window.COVER || []).map((id) => byId.get(id)).filter(Boolean);
const SEQ = PICKED.length ? PICKED : ITEMS;
const $ = (id) => document.getElementById(id);

const W = ["日", "月", "火", "水", "木", "金", "土"];
const fmt = (d) => {
  const [y, m, dd] = d.split("-").map(Number);
  return `${y}.${String(m).padStart(2, "0")}.${String(dd).padStart(2, "0")} (${W[new Date(y, m - 1, dd).getDay()]})`;
};

/* ============================================================
 * 3D シーン
 * ============================================================ */
/*
 * 3D の描き方
 * - 描画用の canvas は、PC でもスマホでも「画面全体」に固定して敷く。
 *   そのため、拡大した写真は文字の後ろまで、画面の端まで広がる（途中で切れない）。
 * - 写真の位置と操作を受け付ける場所は #stage（PC：画面全体／スマホ：上半分の枠）。
 *   毎フレーム #stage の位置に合わせてカメラの視野をずらすので、スマホで
 *   ページをスクロールしても写真は枠と一緒に動く。
 */
const stage = $("stage");
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const canvas = renderer.domElement;
stage.appendChild(canvas);

const scene = new THREE.Scene();
setupPhotoScene(renderer, scene);
const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 100);

const controls = new OrbitControls(camera, stage);   // 指・マウスの操作は #stage で受け取る
controls.enablePan = false;
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 2.5;
controls.maxDistance = 12;
controls.rotateSpeed = 0.7;

// 写真を載せる台。sway で常にゆっくり揺らす
const pivot = new THREE.Group();
scene.add(pivot);

/*
 * 大きさ合わせ
 * PC：#stage は画面いっぱい（まわりに文字が重なるので、写真は小さめ）
 * スマホ：#stage は画面の上半分の枠。その枠に写真がちょうど収まる距離にする
 */
const mobile = matchMedia("(max-width: 720px)");
let viewDist = 7;
function fitDistance(w, h) {
  if (!mobile.matches) return 7;
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const need = 1.8 * 1.22 / 2;                       // 写真の長辺 1.8 に少し余白
  return Math.max(need / tanV, need / (tanV * (w / h)));
}
function resize() {
  const w = stage.clientWidth || window.innerWidth;
  const h = stage.clientHeight || window.innerHeight;
  // 向きはそのままに、距離だけ合わせ直す（スマホでツールバーが出入りしても向きが戻らないように）
  const next = fitDistance(w, h);
  const dir = camera.position.clone().sub(controls.target);
  camera.position.copy(controls.target).add(dir.lengthSq() ? dir.setLength(next) : new THREE.Vector3(0, 0, next));
  controls.minDistance = next * 0.15;   // 画面からはみ出すほど大きく拡大できる
  controls.maxDistance = next * 1.7;
  viewDist = next;
}
function home() {                                    // 正面の向きに戻す
  controls.target.set(0, 0, 0);
  camera.position.set(0, 0, viewDist);
}
new ResizeObserver(resize).observe(stage);
resize();
home();
// 調整用：URL に ?debug を付けるとコンソールからカメラを触れる
if (location.search.includes("debug")) window.__cover = { camera, controls, pivot, stage };
// マウスのダブルクリックで元の向きに。
// 指の操作では使わない（2本指で拡大して離したときや、2回タップしたときに
// 勝手に元の大きさへ戻ってしまうため）
let lastPointer = "mouse";
stage.addEventListener("pointerdown", (e) => { lastPointer = e.pointerType; });
stage.addEventListener("dblclick", () => { if (lastPointer === "mouse") home(); });

/*
 * 画面全体の canvas に、#stage を基準にした絵を描く
 * #stage の枠を「本来の画面」とみなし、そこからはみ出す部分まで含めて描く
 * （three.js の setViewOffset で、視野を #stage の位置にずらす）
 */
let canvasW = 0, canvasH = 0;
function fitView() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  if (w !== canvasW || h !== canvasH) {           // 画面の大きさが変わったときだけ作り直す
    canvasW = w; canvasH = h;
    renderer.setSize(w, h, false);
  }
  const s = stage.getBoundingClientRect();
  const c = canvas.getBoundingClientRect();
  if (!s.width || !s.height) return;
  camera.aspect = s.width / s.height;
  camera.setViewOffset(s.width, s.height, c.left - s.left, c.top - s.top, w, h);
  camera.updateProjectionMatrix();
}

/* ============================================================
 * 切り替え
 * ============================================================ */
let index = 0;
let current = null;
let leaving = null;
let token = 0;
const FULL_DELAY = 450;   // ジュークボックスで替えたとき、大きな画像を読むまで待つ時間（ms）
// 表紙から外したプリントは、画面から外すだけでなくメモリからも捨てる
const drop = (p) => { if (p) { pivot.remove(p.obj); disposePrint(p.obj); } };

// swapIn：ジュークボックスで入れ替えたとき。それまでの表紙の写真はここですぐに外し、
// 新しい写真はその場で大きくなって現れる。すぐ出せるよう、先に軽いサムネイルで出して
// 元の写真が読めたら差し替える
async function show(i, dir = 1, swapIn = false) {
  if (!SEQ.length) return;
  index = (i + SEQ.length) % SEQ.length;
  const item = SEQ[index];
  renderInfo(item);
  history.replaceState(null, "", "#" + item.id);
  if (swapIn) {
    drop(leaving); drop(current);
    leaving = current = null;
  }

  const my = ++token;
  $("loading").classList.remove("done");
  let obj;
  try {
    const quick = swapIn && item.thumb ? { image: item.thumb } : {};
    obj = await createPhotoPrint({ ...item, ...quick, dateLabel: fmt(item.date) }, renderer, 1.8);
  } catch (e) {
    console.error(e);
    if (my === token) $("loading").textContent = "写真を読み込めませんでした";
    return;
  }
  if (my !== token) { disposePrint(obj); return; }   // 連打されたら古い結果は捨てる
  $("loading").classList.add("done");

  drop(leaving);
  if (current) leaving = { obj: current.obj, t: 0, dir };
  current = { obj, t: swapIn ? 0.35 : 0, dir };    // ジュークボックスからは、大きくなる途中から始めて早く見せる
  flex.x.s = flex.x.v = flex.y.s = flex.y.v = 0;   // たわみは新しい写真でゼロから
  obj.scale.setScalar(0.0001);
  pivot.add(obj);

  // サムネイルで出したときは、元の写真が読めたら同じ位置・向きのまま差し替える。
  // 円盤を回しているあいだは表紙が次々に替わるので、少しとどまってから大きな画像を読む
  if (swapIn && item.thumb && item.thumb !== item.image) {
    await new Promise((r) => setTimeout(r, FULL_DELAY));
    if (my !== token) return;
    const full = await createPhotoPrint({ ...item, dateLabel: fmt(item.date) }, renderer, 1.8).catch(() => null);
    if (!full) return;
    if (my !== token || !current || current.obj !== obj) { disposePrint(full); return; }
    full.position.copy(obj.position);
    full.rotation.copy(obj.rotation);
    full.scale.copy(obj.scale);
    pivot.remove(obj);
    disposePrint(obj);
    pivot.add(full);
    current.obj = full;
  }
}

function renderInfo(item) {
  const info = document.querySelector(".item-info");
  info.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }],
    { duration: 400, easing: "ease-out" });
  $("itemName").textContent = item.title || fmt(item.date);
  // 情報欄は英語・数字だけで（2026.11.22 Sun）
  const [yy, mm, dd] = item.date.split("-");
  $("metaDate").textContent = `${yy}.${mm}.${dd} ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(+yy, mm - 1, +dd).getDay()]}`;
  // 撮影情報：あるものだけ（位置情報などは元から入っていない）
  const x = item.exif || {};
  const exp = [x.f && `F${x.f}`, x.shutter && `${x.shutter}s`, x.iso && `ISO${x.iso}`, x.focal && `${x.focal}mm`]
    .filter(Boolean).join(" ");
  for (const [row, cell, val] of [["rowCamera", "metaCamera", x.camera], ["rowLens", "metaLens", x.lens], ["rowExp", "metaExp", exp]]) {
    $(row).hidden = !val;
    $(cell).textContent = val || "";
  }
  $("itemTitle").href = `diary.html?d=${item.id}`;
  beat?.setItem(item);           // 表紙の写真のビートへ（次の小節の頭で替わる）
}

/* ============================================================
 * アニメーション
 * ============================================================ */
const clock = new THREE.Clock();
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

/*
 * イントロ（写真が舞って中央に着地し、文字がフェードインする）
 * <body data-intro> のページでだけ動く。いまは intro.html（テストページ）だけ。
 * 「動きを減らす」設定の端末では出さない。
 */
const INTRO_ON = document.body.hasAttribute("data-intro") &&
  !matchMedia("(prefers-reduced-motion: reduce)").matches;
let introUpdate = null;          // イントロ中、毎フレーム呼ぶ処理
let jukeUpdate = null;           // ジュークボックス（jukebox.html）を毎フレーム動かす処理
let beat = null;                 // 写真のビート（<body data-beat> のページだけ。beat/beat-link.js）
let kickPulse = 0;               // キックが鳴った直後ほど大きい（0〜1）。写真が脈打つ
const BEAT_FX = {
  pulse: 0.006,   // キックで写真の四辺が手前へ反る量（0 で反らない）。かなり控えめに
  bump: 0.002,    // キックで写真が大きくなる割合
  decay: 9,       // 脈打ちが収まる速さ（大きいほど早く収まる）
};
let sway = INTRO_ON ? 0 : 1;     // 揺れの強さ 0〜1
let swayOn = !INTRO_ON;

/*
 * 回したときのたわみ（慣性）
 * カメラが写真のまわりを回る速さを測り、その速さに応じて紙の端を少し遅らせる。
 * ばねでつないでいるので、手を離すと少しだけ揺れ戻ってから元の形に落ち着く。
 */
const FLEX = {
  amount: 0.014,  // 回す速さ → たわみ量の係数。大きいほどよく曲がる（0 でたわまない）
  max: 0.08,      // たわみの上限
  stiffness: 140, // ばねの硬さ。大きいほど早く戻る
  damping: 11,    // 揺れの収まりやすさ。小さいほど揺れ戻りが続く
};
const flex = {
  x: { s: 0, v: 0 }, y: { s: 0, v: 0 },
  prev: null,
};
const sph = new THREE.Spherical();
function updateFlex(dt) {
  if (!current || dt <= 0) return;
  sph.setFromVector3(camera.position.clone().sub(controls.target));
  let wx = 0, wy = 0;
  if (flex.prev) {
    let dTheta = sph.theta - flex.prev.theta;
    if (dTheta > Math.PI) dTheta -= Math.PI * 2;
    if (dTheta < -Math.PI) dTheta += Math.PI * 2;
    const dPhi = sph.phi - flex.prev.phi;
    // ダブルクリックで向きを戻したときなどの大きな飛びは無視する
    if (Math.abs(dTheta) < 0.5 && Math.abs(dPhi) < 0.5) { wx = dTheta / dt; wy = dPhi / dt; }
  }
  flex.prev = { theta: sph.theta, phi: sph.phi };

  const clamp = (n) => Math.max(-FLEX.max, Math.min(FLEX.max, n));
  // 端は回る向きと逆に遅れる：左右は -θ の速さ、上下は +φ の速さ
  for (const [axis, target] of [[flex.x, clamp(-FLEX.amount * wx)], [flex.y, clamp(FLEX.amount * wy)]]) {
    const acc = FLEX.stiffness * (target - axis.s) - FLEX.damping * axis.v;
    axis.v += acc * dt;
    axis.s = clamp(axis.s + axis.v * dt);
  }
  const fx = Math.abs(flex.x.s) < 1e-4 ? 0 : flex.x.s;
  const fy = Math.abs(flex.y.s) < 1e-4 ? 0 : flex.y.s;
  current.obj.userData.flex?.(fx, fy, BEAT_FX.pulse * kickPulse);
}

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // ふわっと揺れる（イントロ中は止めておき、着地後に少しずつ揺れ始める）
  if (swayOn) sway = Math.min(1, sway + dt * 0.6);
  const sw = sway * sway * (3 - 2 * sway);
  pivot.rotation.y = sw * Math.sin(t * 0.45) * 0.3;
  pivot.rotation.x = sw * (Math.sin(t * 0.3) * 0.08 - 0.05);
  pivot.position.y = sw * Math.sin(t * 0.8) * 0.03;
  introUpdate?.(dt);
  jukeUpdate?.(dt);

  // ビート：走査線の位置と、キックの脈打ち
  let scan = -1, half = -1;
  if (beat) {
    const b = beat.frame();
    scan = b.scan;
    half = b.half;
    if (b.kick) kickPulse = Math.max(kickPulse, b.kick);
  }
  kickPulse *= Math.exp(-dt * BEAT_FX.decay);
  if (kickPulse < 1e-3) kickPulse = 0;
  current?.obj.userData.setScan?.(scan, half);
  leaving?.obj.userData.setScan?.(-1);

  if (current) {
    current.t = Math.min(1, current.t + dt * 2.2);
    const k = easeOut(current.t);
    current.obj.scale.setScalar((0.85 + 0.15 * k) * Math.max(k, 0.0001) * (1 + BEAT_FX.bump * kickPulse));
    current.obj.position.x = (1 - k) * 1.5 * current.dir;
    current.obj.rotation.z = (1 - k) * 0.15 * current.dir;
  }
  if (leaving) {
    leaving.t = Math.min(1, leaving.t + dt * 3);
    const k = easeOut(leaving.t);
    leaving.obj.scale.setScalar(1 - k + 0.0001);
    leaving.obj.position.x = -k * 1.5 * leaving.dir;
    if (leaving.t >= 1) { drop(leaving); leaving = null; }
  }

  controls.update();
  updateFlex(dt);
  fitView();
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

/* ============================================================
 * UI
 * ============================================================ */
$("prevBtn").addEventListener("click", () => show(index - 1, -1));
$("nextBtn").addEventListener("click", () => show(index + 1, 1));
window.addEventListener("keydown", (e) => {
  if (document.querySelector(".overlay:not([hidden])")) {
    if (e.key === "Escape") closeAll();
    return;
  }
  if (e.key === "ArrowLeft") show(index - 1, -1);
  if (e.key === "ArrowRight") show(index + 1, 1);
});

// スマホのメニュー（丸い3本線ボタン）。PC ではボタンが出ないので何も起きない
const menuBtn = $("menuBtn");
function setMenu(on) {
  document.body.classList.toggle("menu-open", on);
  menuBtn.setAttribute("aria-expanded", String(on));
  menuBtn.setAttribute("aria-label", on ? "メニューを閉じる" : "メニューを開く");
}
menuBtn.addEventListener("click", () => setMenu(!document.body.classList.contains("menu-open")));
$("navs").addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
document.addEventListener("click", (e) => {   // パネルの外を押したら閉じる
  if (document.body.classList.contains("menu-open") && !e.target.closest("#navs, #menuBtn")) setMenu(false);
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && document.body.classList.contains("menu-open")) { setMenu(false); menuBtn.focus(); }
});
window.addEventListener("pageshow", () => setMenu(false));

function open(id) { closeAll(); $(id).hidden = false; }
function closeAll() { document.querySelectorAll(".overlay").forEach((o) => (o.hidden = true)); }

document.querySelectorAll("[data-open]").forEach((a) =>
  a.addEventListener("click", (e) => { e.preventDefault(); open(a.dataset.open); }));
document.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", closeAll));
document.querySelectorAll(".overlay").forEach((o) =>
  o.addEventListener("click", (e) => { if (e.target === o) closeAll(); }));

// 右下のナビ：site.config.js で public: true のページだけ並べる
for (const p of (window.SITE?.pages || []).filter((p) => p.public)) {
  const li = document.createElement("li");
  const a = document.createElement("a");
  a.href = p.href;
  a.textContent = p.title;
  li.appendChild(a);
  $("siteNav").appendChild(li);
}

// 全写真一覧：日付ごとにまとめ、日付は見出しとして1回だけ出す
function buildGrid() {
  $("countAll").textContent = ITEMS.length;
  const box = $("gridList");
  box.innerHTML = "";
  let list = null, lastDate = null;
  ITEMS.forEach((item, i) => {
    if (item.date !== lastDate) {
      lastDate = item.date;
      const sec = document.createElement("section");
      sec.className = "grid-day";
      const h = document.createElement("h3");
      h.textContent = fmt(item.date);
      list = document.createElement("ul");
      list.className = "grid";
      sec.append(h, list);
      box.appendChild(sec);
    }
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-label", item.title || fmt(item.date));
    const img = document.createElement("img");
    img.alt = ""; img.loading = "lazy"; img.src = item.thumb || item.image;   // 一覧は軽いサムネイル
    btn.appendChild(img);
    if (item.title) {                                  // 見出しがある写真だけ名前を添える
      const name = document.createElement("span");
      name.className = "g-name";
      name.textContent = item.title;
      btn.appendChild(name);
    }
    btn.addEventListener("click", () => {
      const k = SEQ.indexOf(item);
      if (k < 0) { location.href = `diary.html?d=${encodeURIComponent(item.id)}`; return; }   // 表紙に選んでいない写真は1枚表示へ
      closeAll();
      show(k, k >= index ? 1 : -1);
    });
    if (item.w && item.h) li.style.setProperty("--ar", (item.w / item.h).toFixed(4));   // 写真の縦横比
    li.appendChild(btn);
    list.appendChild(li);
  });
}

/* ============================================================
 * 起動（裏面の印字に使うフォントを待ってから）
 * ============================================================ */
await document.fonts.load('20px "Zen Kaku Gothic New"').catch(() => {});
buildGrid();
if (document.body.hasAttribute("data-beat") && $("beatBtn")) {
  const { setupBeat } = await import("./beat/beat-link.js?v=202612011346");
  // 鳴っているあいだ、ジュークボックスの円盤は1小節ごとに1枚送る（テンポに合わせて回る）
  beat = setupBeat({
    button: $("beatBtn"), rings: $("beatRings"),
    onBar: () => jukeUpdate?.advance?.(),
    // ロック画面・通知に出す名前と、そこからの「次へ / 前へ」
    titleOf: (item) => item.title || fmt(item.date),
    onNext: () => show(index + 1, 1),
    onPrev: () => show(index - 1, -1),
  });
  window.__beat = beat;   // 確認用（開発者ツールから __beat.status() で状態を見られる）
}
if (!SEQ.length) $("loading").textContent = "まだ写真がありません";
const start = Math.max(0, SEQ.findIndex((it) => "#" + it.id === location.hash));
if (INTRO_ON && SEQ.length) {
  await playIntro(start);
} else {
  document.body.classList.add("intro-done");
  show(start);
  tick();
}

/*
 * ジュークボックス（左で写真が回る）
 * <body data-jukebox> のページでだけ動く。いまは index.html（本番の表紙）と jukebox.html（テストページ）。
 * マウスでは左の縁にカーソルを持っていくと開き、指で操作する端末では丸いボタンで開く（くわしくは jukebox.js）。
 */
// 円盤に並べる写真：data/jukebox.js で選んであればその写真をその順に（管理アプリの「ジュークボックス」で選ぶ）。
// 何も選んでいなければ、表紙の写真をすべて新しい順に（64枚より多いぶんは、円盤を回しながら奥で差し替える）
const JUKE_PICKED = (window.JUKEBOX_LIST || []).map((id) => byId.get(id)).filter(Boolean);
const JUKE = JUKE_PICKED.length ? JUKE_PICKED : SEQ;
if (document.body.hasAttribute("data-jukebox") && JUKE.length > 1) {
  const { setupJukebox } = await import("./jukebox.js?v=202612011346");
  jukeUpdate = await setupJukebox({
    scene, camera, renderer, stage, controls, pivot,
    items: JUKE,
    getViewDist: () => viewDist,
    getCurrent: () => SEQ[index],                // 表紙に出ている写真（円盤には入れない）
    beatSync: () => !!beat?.playing,             // ビートが鳴っているあいだは、小節に合わせて送る
    onTick: () => beat?.click(),                 // 指で回したときの「カチッ」に音も

    loadPrint: (item) => createPhotoPrint(
      { ...item, image: item.thumb || item.image, dateLabel: fmt(item.date) }, renderer, 1.8, { lite: true }),
    disposePrint,
    onPick: (item, swapIn) => {
      let k = SEQ.indexOf(item);
      if (k < 0) { SEQ.splice(index + 1, 0, item); k = index + 1; }   // 表紙の並びにない写真は、今の写真の次に入れる
      if (k !== index) show(k, swapIn ? 0 : k > index ? 1 : -1, swapIn);
    },
  });
}

async function playIntro(i) {
  document.body.classList.add("intro");
  controls.enabled = false;
  tick();
  fitView();                                    // カメラの縦横比を先に合わせる（通り道の計算に使う）
  const heroItem = SEQ[i];
  // 一緒に舞う写真：表紙の写真以外から、ばらばらに選ぶ
  const pool = ITEMS.filter((it) => it !== heroItem).sort(() => Math.random() - 0.5);
  const { runIntro } = await import("./intro.js?v=202612011346");
  try {
    const hero = await runIntro({
      scene, camera, viewDist,
      heroItem,
      extraItems: pool,
      loadPrint: (item, thumb) => createPhotoPrint(
        { ...item, image: thumb ? (item.thumb || item.image) : item.image, dateLabel: fmt(item.date) }, renderer, 1.8),
      setUpdate: (f) => { introUpdate = f; if (f) $("loading").classList.add("done"); },
    });
    // 着地した写真を、いつもの表示（揺れる台）へ引き継ぐ
    scene.remove(hero);
    pivot.add(hero);
    index = i;
    current = { obj: hero, t: 1, dir: 0 };
    ++token;
    renderInfo(heroItem);
    history.replaceState(null, "", "#" + heroItem.id);
  } catch (e) {
    console.error("イントロを再生できませんでした", e);
    show(i);
  }
  $("loading").classList.add("done");
  controls.enabled = true;
  swayOn = true;
  document.body.classList.add("intro-done");
}

// URL の #id が直接書き換えられたときも追従する
window.addEventListener("hashchange", () => {
  const i = SEQ.findIndex((it) => "#" + it.id === location.hash);
  if (i >= 0 && i !== index) show(i, i > index ? 1 : -1);
});
