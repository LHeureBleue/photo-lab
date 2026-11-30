/*
 * 表紙のイントロ：写真のプリントが舞いながら降りてきて、最後の1枚が中央に着地する
 * ------------------------------------------------------------
 * <body data-intro> のページでだけ main.js から呼ばれる（いまは intro.html だけ）。
 *
 * 写真の通り道は、画面の中心を (0, 0)、右端・上端を 1 とした座標で決めている。
 *   z は手前（カメラ側）への飛び出し。大きいほど手前を大きく横切る。
 *   GREEN  … 表紙の写真が通る道。上から右へ大きく回り込んで中央に降りる
 *   ORANGE … ほかの写真が通る道。上から左へ回り、画面の下を抜けていく
 * 調整したいときは、下の INTRO の数字と、通り道の点を変える。
 */
import * as THREE from "three";

export const INTRO = {
  extras: 8,          // 一緒に舞う写真の枚数（表紙の写真のほか）
  heroDelay: 0.5,     // 表紙の写真が飛び始めるまで（秒）
  heroTime: 3.6,      // 表紙の写真が着地するまで（秒）
  extraTime: [2.6, 3.6], // ほかの写真が画面を横切る時間（秒・この範囲でばらつく）
  extraStagger: 1.6,  // ほかの写真が飛び始める時間のばらつき（秒）
  spread: 0.16,       // ほかの写真の通り道のずれ幅
  flutter: 0.07,      // 紙のたわみ（ひらひら）の強さ
};

// 表紙の写真が通る道（緑の線）。最後の点が中央＝着地点
const GREEN = [
  [-0.55, 1.45, 0.4], [-0.25, 0.92, 0.9], [0.3, 0.74, 1.3], [0.64, 0.52, 1.6],
  [0.78, 0.18, 1.5], [0.68, -0.1, 1.1], [0.4, -0.2, 0.6], [0.12, -0.08, 0.2], [0, 0, 0],
];
// ほかの写真が緑の道を通るときは、中央に止まらずに下へ抜ける
const GREEN_PASS = [...GREEN.slice(0, -1), [-0.06, -0.4, 0.7], [-0.25, -1.6, 1.2]];
// オレンジの線
const ORANGE = [
  [-0.05, 1.45, -0.4], [-0.13, 0.55, 0.1], [-0.38, 0.36, 0.5], [-0.72, 0.28, 0.9],
  [-0.82, 0.0, 1.3], [-0.74, -0.4, 1.6], [-0.52, -0.76, 1.8], [-0.12, -0.96, 1.5],
  [0.35, -1.08, 1.1], [1.1, -1.6, 0.7],
];

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * @returns {Promise<THREE.Object3D>} 中央に着地した表紙の写真（scene に入ったまま返す）
 */
export async function runIntro({ scene, camera, viewDist, loadPrint, heroItem, extraItems, setUpdate }) {
  // 写真を先にすべて読み込む（ほかの写真は軽いサムネイルで）。読めなかったものは飛ばさない
  const [hero, ...extras] = await Promise.all([
    loadPrint(heroItem, false),
    ...extraItems.slice(0, INTRO.extras).map((it) => loadPrint(it, true).catch(() => null)),
  ]);

  // 正規化座標 → 3D の座標。画面の見えている範囲は z=0 の面で測る
  const halfH = viewDist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const halfW = halfH * camera.aspect;
  const toCurve = (pts, dx = 0, dy = 0, dz = 0) => new THREE.CatmullRomCurve3(
    pts.map(([x, y, z], i) => {
      // ずれは道の途中だけにかけ、入口・出口は画面の外のまま
      const k = i === 0 || i === pts.length - 1 ? 0.4 : 1;
      return new THREE.Vector3((x + dx * k) * halfW, (y + dy * k) * halfH, z + dz * k);
    }), false, "centripetal");

  const fliers = [];
  const rnd = (a, b) => a + Math.random() * (b - a);
  extras.filter(Boolean).forEach((obj, i) => {
    const s = INTRO.spread;
    const path = i % 2 ? GREEN_PASS : ORANGE;
    fliers.push({
      obj,
      curve: toCurve(path, rnd(-s, s), rnd(-s, s), rnd(-0.9, 0.5)),
      start: rnd(0, INTRO.extraStagger) + (i % 2 ? 0.25 : 0),
      dur: rnd(...INTRO.extraTime),
      spin: [rnd(1.2, 2.6), rnd(0.8, 2.0), rnd(0.6, 1.6)].map((v) => v * (Math.random() < 0.5 ? -1 : 1)),
      phase: rnd(0, Math.PI * 2),
      scale: rnd(0.55, 0.85),
    });
  });
  const heroFlier = {
    obj: hero, curve: toCurve(GREEN), start: INTRO.heroDelay, dur: INTRO.heroTime,
    spin: [1.7, 1.1, 0.9], phase: 0.6, scale: 1, hero: true,
  };
  fliers.push(heroFlier);
  for (const f of fliers) { f.obj.visible = false; scene.add(f.obj); }

  const end = Math.max(...fliers.map((f) => f.start + f.dur));
  let time = 0;

  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      for (const f of fliers) if (!f.hero) scene.remove(f.obj);
      hero.position.set(0, 0, 0);
      hero.rotation.set(0, 0, 0);
      hero.scale.setScalar(1);
      hero.userData.flex?.(0, 0);
      hero.visible = true;
      setUpdate(null);
      removeEventListener("pointerdown", finish);
      removeEventListener("keydown", finish);
      removeEventListener("wheel", finish);
      resolve(hero);
    };
    // 押す・キーを打つ・スクロールで、イントロを飛ばす
    addEventListener("pointerdown", finish);
    addEventListener("keydown", finish);
    addEventListener("wheel", finish, { passive: true });

    setUpdate((dt) => {
      time += dt;
      for (const f of fliers) {
        const raw = (time - f.start) / f.dur;
        if (raw <= 0) continue;
        if (raw >= 1 && !f.hero) { f.obj.visible = false; continue; }
        f.obj.visible = true;
        // 表紙の写真は最後にゆっくり減速して着地する
        const u = f.hero ? 1 - Math.pow(1 - Math.min(raw, 1), 2.4) : raw;
        f.curve.getPointAt(Math.min(u, 1), f.obj.position);

        // くるくる回りながら舞う。表紙の写真は着地に近づくほど回転が収まり、最後は正面を向く
        const calm = f.hero ? 1 - smooth(0.45, 1, raw) : 1;
        const t = time + f.phase;
        f.obj.rotation.set(
          calm * (Math.sin(t * f.spin[0]) * 1.1),
          calm * (Math.sin(t * f.spin[1] * 0.8) * 1.4 + t * f.spin[1] * 0.6 * (f.hero ? 0 : 1)),
          calm * (Math.sin(t * f.spin[2]) * 0.7),
        );
        // 紙がひらひらたわむ
        const fl = INTRO.flutter * calm;
        f.obj.userData.flex?.(Math.sin(t * 5.3) * fl, Math.cos(t * 4.1) * fl * 0.7);
        // 入ってくるときに少しずつ大きく（画面の外から急に現れないように）
        f.obj.scale.setScalar(f.scale * (0.6 + 0.4 * smooth(0, 0.25, raw)));
      }
      if (time >= end) finish();
    });
  });
}
