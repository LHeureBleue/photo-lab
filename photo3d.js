/*
 * 写真を「印刷した写真（プリント）」として3Dで作る部品。表紙（main.js）で使う。
 * ------------------------------------------------------------
 * - 薄い紙の厚みがあり、反っている（反り方は7種類。下の CURL で設定）
 * - 表面は光沢紙。揺れると光の映り込みが動く
 * - 裏面は白い印画紙で、BACK_PRINT と日付が薄く印字されている
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

/** ビートの走査線の見え方（beat/beat-link.js で音を鳴らしているときだけ出る） */
export const SCAN = {
  line: 0.14,        // 線の明るさ（前は 0.35）
  tail: 0.04,        // 線のうしろに残る光の明るさ（前は 0.1）
  width: 0.003,      // 線の太さ（写真の幅に対して。前は 0.004）
  tailLength: 45,    // 残る光の短さ（大きいほど短い）
  fade: 0.14,        // 上半分・下半分だけを走るとき、真ん中の区切りに向かって線が薄れていく長さ（写真の高さに対して）
  // ほんの少しのギザギザ（アナログ感）：線の位置を、高さごとにごくわずかに左右へずらす
  jitter: 0.0012,    // ずれの大きさ（写真の幅に対して。線の太さの半分以下）
  jitterDensity: 70, // ギザギザの細かさ（写真の高さあたりの折れ目の数）
  jitterSpeed: 8,    // ギザギザの形が変わる回数（1秒あたり。0 で動かない）
};

/** 裏面に印字する名前 */
export const BACK_PRINT = "Uda Toma";

/* ---------- 写真ごとに同じ反り方になる乱数 ---------- */
function rng(seed) {
  let s = 0;
  for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("画像を読み込めません: " + src));
    img.src = src;
  });
}

/** 写真の色がそのまま出るようにレンダラーと照明を整える */
export function setupPhotoScene(renderer, scene) {
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe9e5dc, 0.6));
  const key = new THREE.DirectionalLight(0xffffff, 0.8);
  key.position.set(-2, 3, 4);
  scene.add(key);
  const back = new THREE.DirectionalLight(0xffffff, 0.9);   // 裏返したとき用
  back.position.set(1.5, 2, -4);
  scene.add(back);
}

/* 写真の表面：長辺 2048px までに収める */
function frontTexture(img, renderer) {
  const max = Math.min(2048, renderer.capabilities.maxTextureSize);
  const iw = img.naturalWidth || 1200, ih = img.naturalHeight || 900;
  const k = Math.min(1, max / Math.max(iw, ih));
  const c = document.createElement("canvas");
  c.width = Math.round(iw * k); c.height = Math.round(ih * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return { tex: t, aspect: c.width / c.height };
}

/* 裏面：少し黄みがかった印画紙に、斜めに薄く文字を印字 */
function backTexture(label, aspect, rand, w = 1024) {
  const h = Math.round(w / aspect);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.fillStyle = "#f6f3ec"; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 4000 * (w / 1024) ** 2; i++) {   // 紙の繊維っぽいざらつき
    g.fillStyle = `rgba(120,110,90,${rand() * 0.05})`;
    g.fillRect(rand() * w, rand() * h, 1.5, 1.5);
  }
  g.save();
  g.translate(w / 2, h / 2); g.rotate(-0.35);
  g.fillStyle = "rgba(90,110,140,0.18)";
  g.font = `500 ${Math.round(w * 0.028)}px "Zen Kaku Gothic New", sans-serif`;
  g.textAlign = "center";
  const step = w * 0.09;
  for (let y = -h; y < h; y += step)
    for (let x = -w; x < w; x += w * 0.42)
      g.fillText(label, x + ((y / step) % 2 ? w * 0.21 : 0), y);
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ============================================================
 * 反り方
 * ------------------------------------------------------------
 * CURL.mode
 *   "seeded" … 写真ごとに決まった反り方（同じ写真はいつ見ても同じ形）
 *   "random" … 表示するたびに毎回ちがう反り方
 * CURL.types … 使う反り方と、選ばれやすさ（数字が大きいほど出やすい。0 で使わない）
 * 記事ごとに決めたいときは data/diary.js の記事に "curl": "corner" のように書く。
 * ============================================================ */
export const CURL = {
  mode: "seeded",
  // 反る向き  "back" … 端が奥（裏面側）へ反る / "front" … 手前（写真の面側）へ反る / "both" … 写真ごとにどちらか
  direction: "back",
  // 反りの強さの倍率。1 が標準、0.5 で半分、0 で全部まっ平ら
  strength: 1,
  types: {
    "bow":       3,   // 弓なり：長い辺の方向にゆるく反る（いちばん普通のプリント）
    "bow-short": 2,   // 弓なり：短い辺の方向に反る
    "corner":    2,   // 角が1つだけ浮く
    "roll":      1,   // 端が1辺だけくるっと丸まる
    "wave":      1,   // 湿気を吸ったように波打つ
    "twist":     1,   // 対角にねじれる
    "flat":      1,   // ほぼ平ら
  },
};
export const CURL_TYPES = Object.keys(CURL.types);

function pickType(rand) {
  const list = Object.entries(CURL.types).filter(([, w]) => w > 0);
  let r = rand() * list.reduce((s, [, w]) => s + w, 0);
  for (const [name, w] of list) if ((r -= w) < 0) return name;
  return "bow";
}

/*
 * 紙を反らせる。u, v は写真の中の位置（-1〜1）、W, H は写真の大きさ。
 * どの反り方にも、ごくわずかなねじれを足して「完全に整った形」にならないようにする。
 */
function bendGeometry(geo, W, H, rand, type) {
  const long = W >= H ? "x" : "y", short = long === "x" ? "y" : "x";
  const sign = () => (rand() < 0.5 ? 1 : -1);
  const p = geo.attributes.position;
  const z = new Float32Array(p.count);
  const k = Math.max(0, CURL.strength);
  // 反る向き：-1 で奥（裏面側）、+1 で手前（写真の面側）
  const dir = CURL.direction === "front" ? 1 : CURL.direction === "both" ? sign() : -1;
  const microTwist = type === "flat" ? 0 : (rand() - 0.5) * 0.012 * k;

  // 端の丸まり（roll）は紙の長さを保ったまま円筒に巻きつけるので、x / y も動かす
  let roll = null;
  if (type === "roll" && k > 0) {
    const axis = rand() < 0.7 ? short : long;   // 丸まるのは短い辺が多い
    const half = (axis === "x" ? W : H) / 2;
    const len = half * 2 * (0.12 + rand() * 0.08);       // 丸まる部分の長さ（辺の 12〜20%）
    const angle = THREE.MathUtils.degToRad((25 + rand() * 20) * Math.min(k, 2));
    roll = { axis, side: sign(), start: half - len, R: len / angle };
  }

  // 反りの大きさ（写真の長辺 ≒ 1.8 に対する高さ）。長辺・短辺方向の弓なりは特に控えめ
  const amp = k * ({
    bow: 0.018 + rand() * 0.017,
    "bow-short": 0.012 + rand() * 0.013,
    corner: 0.05 + rand() * 0.04,
    wave: 0.005 + rand() * 0.006,
    twist: 0.035 + rand() * 0.025,
    flat: 0.003 + rand() * 0.004,
  }[type] ?? 0);
  const cx = sign(), cy = sign();
  const waveAxis = rand() < 0.5 ? "x" : "y", waveK = 1.5 + rand() * 1.5, phase = rand() * Math.PI * 2;

  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const u = x / (W / 2), v = y / (H / 2);
    const at = (axis) => (axis === "x" ? u : v);
    let dz = microTwist * u * v;
    switch (type) {
      case "bow":       dz += amp * at(long) ** 2; break;
      case "bow-short": dz += amp * at(short) ** 2; break;
      case "flat":      dz += amp * at(long) ** 2; break;
      case "twist":     dz += amp * u * v; break;
      case "wave":      dz += amp * Math.sin(at(waveAxis) * Math.PI * waveK + phase); break;
      case "corner": {
        // 選んだ角に近いほど大きく浮く（角から遠い側は平ら）
        const d = ((u * cx + 1) / 2 + (v * cy + 1) / 2) / 2;      // 0〜1、1 が角
        const s = Math.min(1, Math.max(0, (d - 0.5) / 0.5));
        dz += amp * s * s * s;
        break;
      }
      case "roll": {
        if (!roll) break;
        const a = (roll.axis === "x" ? x : y) * roll.side;
        if (a > roll.start) {
          const th = (a - roll.start) / roll.R;
          const na = (roll.start + roll.R * Math.sin(th)) * roll.side;
          if (roll.axis === "x") p.setX(i, na); else p.setY(i, na);
          dz += roll.R * (1 - Math.cos(th));
        }
        break;
      }
    }
    z[i] = dz * dir;
  }

  // 前後の真ん中が 0 になるようにそろえる（回転の中心が紙の中に来るように）
  let min = Infinity, max = -Infinity;
  for (const v of z) { if (v < min) min = v; if (v > max) max = v; }
  const mid = (min + max) / 2;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + z[i] - mid);
  geo.computeVertexNormals();
}

/**
 * 写真1枚ぶんのプリントを作る。長辺が size になる。
 * lite：小さく並べる用（ジュークボックス）。裏面の画像と形の細かさを落として、メモリを軽くする
 * @param {{id:string, image:string, dateLabel?:string}} item
 */
export async function createPhotoPrint(item, renderer, size = 2, { lite = false } = {}) {
  const rand = CURL.mode === "random" ? Math.random : rng(item.id);
  const type = CURL_TYPES.includes(item.curl) ? item.curl : pickType(rand);
  const photo = await loadImage(item.image);
  const { tex, aspect } = frontTexture(photo, renderer);

  const W = aspect >= 1 ? size : size * aspect;
  const H = aspect >= 1 ? size / aspect : size;
  const T = size * 0.006;                                   // 紙の厚み
  const seg = lite ? 24 : 96;
  const geo = new THREE.BoxGeometry(W, H, T, seg, Math.max(lite ? 4 : 8, Math.round(seg * H / W)), 1);
  // 反らせる前の位置（-1〜1）を覚えておく：回したときのたわみ（flex）に使う
  const pos = geo.attributes.position;
  const fu = new Float32Array(pos.count), fv = new Float32Array(pos.count), fp = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / (W / 2), v = pos.getY(i) / (H / 2);
    fu[i] = u * Math.abs(u);          // 中心は動かず、端ほど大きく動く
    fv[i] = v * Math.abs(v);
    fp[i] = (u * u + v * v) / 2;      // ビートの脈打ち：四辺がそろって手前へ
  }
  bendGeometry(geo, W, H, rand, type);
  const baseZ = Float32Array.from({ length: pos.count }, (_, i) => pos.getZ(i));

  const edge = new THREE.MeshStandardMaterial({
    color: 0xf2efe8, roughness: 0.9, emissive: 0xf2efe8, emissiveIntensity: 0.35,
  });
  const front = new THREE.MeshPhysicalMaterial({
    map: tex, roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.2, envMapIntensity: 0.22,
  });
  const backTex = backTexture(`${BACK_PRINT}  ${item.dateLabel || ""}`.trim(), aspect, rand, lite ? 256 : 1024);
  // 紙の白さが沈まないよう、裏面は少しだけ自ら明るくする
  const back = new THREE.MeshStandardMaterial({
    map: backTex, roughness: 0.95, emissive: 0xffffff, emissiveMap: backTex, emissiveIntensity: 0.22,
  });
  // ビートの走査線（beat/beat-link.js）：写真の面の上を、左から右へ細い光が通る。-1 で消える
  // half：0＝上半分だけ、1＝下半分だけ、-1＝写真の縦いっぱい
  const scanU = { value: -1 }, halfU = { value: -1 }, timeU = { value: 0 };
  front.onBeforeCompile = (sh) => {
    sh.uniforms.uScan = scanU;
    sh.uniforms.uHalf = halfU;
    sh.uniforms.uTime = timeU;
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform float uScan;
        uniform float uHalf;
        uniform float uTime;
        float scanHash1(float n) { return fract(sin(n * 127.1) * 43758.5453); }`)
      // hm：上半分・下半分だけを走るときは、真ん中の区切りでぷつりと切らず、区切りに向かってなめらかに薄れさせる
      // （シェーダーの中には日本語を書かない。ブラウザによっては読み込めなくなるため）
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float hm = uHalf < 0.0 ? 1.0
          : uHalf < 0.5 ? smoothstep(0.5, 0.5 + ${SCAN.fade.toFixed(3)}, vMapUv.y)
          : 1.0 - smoothstep(0.5 - ${SCAN.fade.toFixed(3)}, 0.5, vMapUv.y);
        if (uScan >= 0.0 && hm > 0.0) {
          float jy = vMapUv.y * ${SCAN.jitterDensity.toFixed(1)} + mod(floor(uTime * ${SCAN.jitterSpeed.toFixed(1)}), 97.0) * 7.13;
          float jz = mix(scanHash1(floor(jy)), scanHash1(floor(jy) + 1.0), fract(jy));   // zigzag
          float d = uScan - vMapUv.x + (jz - 0.5) * 2.0 * ${SCAN.jitter.toFixed(5)};
          float line = 1.0 - smoothstep(0.0, ${SCAN.width.toFixed(4)}, abs(d));
          float tail = d > 0.0 ? exp(-d * ${SCAN.tailLength.toFixed(1)}) : 0.0;
          totalEmissiveRadiance += vec3(line * ${SCAN.line.toFixed(3)} + tail * ${SCAN.tail.toFixed(3)}) * hm;
        }`);
  };
  // BoxGeometry の面の順番：+x, -x, +y, -y, +z(表), -z(裏)
  const mesh = new THREE.Mesh(geo, [edge, edge, edge, edge, front, back]);

  /*
   * 回したときのたわみ。紙を持って振ると、端が少し遅れてついてくる感じを出す。
   *   fx … 左右に回したときのたわみ量（左右の端が前後逆向きに動く）
   *   fy … 上下に回したときのたわみ量
   *   pulse … ビートの脈打ち（四辺がそろって手前へ反る）
   * どれも 0 なら元の形に戻る。
   */
  let lastFx = 0, lastFy = 0, lastP = 0;
  mesh.userData.flex = (fx, fy, pulse = 0) => {
    if (Math.abs(fx - lastFx) < 1e-5 && Math.abs(fy - lastFy) < 1e-5 && Math.abs(pulse - lastP) < 1e-5) return;
    lastFx = fx; lastFy = fy; lastP = pulse;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, baseZ[i] + fx * fu[i] + fy * fv[i] + pulse * fp[i]);
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  };
  mesh.userData.setScan = (x, half = -1) => { scanU.value = x; halfU.value = half; timeU.value = (performance.now() / 1000) % 1000; };
  return mesh;
}

/* プリントを捨てる：形・材質・画像を GPU のメモリから外す（外さないと、写真を替えるたびにたまっていく） */
export function disposePrint(obj) {
  if (!obj) return;
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    for (const m of [].concat(o.material || [])) {
      for (const k of ["map", "emissiveMap"]) if (m[k]) m[k].dispose();
      m.dispose();
    }
  });
}
