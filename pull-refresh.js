/*
 * 引っ張って更新（スマホ）
 * ------------------------------------------------------------
 * ページのいちばん上で、指で下に引っ張って離すと再読み込みする。
 * - 表紙の3D写真の上から引いたときは、写真を回す操作なので反応しない
 * - 開いている一覧（全写真）の中でも反応しない
 * - 再読み込みの前に写真データ（data/diary.js）を取り直すので、
 *   新しく追加した写真もすぐに出る
 * ブラウザ標準の「引っ張って更新」は二重にならないよう止めている。
 */
(() => {
  if (!("ontouchstart" in window)) return;

  const THRESHOLD = 70;     // これ以上引いたら更新（px）
  const MAX = 110;          // 引っぱれる最大（px）

  const css = document.createElement("style");
  css.textContent = `
    html, body { overscroll-behavior-y: contain; }
    .ptr {
      position: fixed; left: 50%; top: 0; z-index: 50;
      display: flex; align-items: center; gap: 8px;
      padding: 8px 14px; border-radius: 999px;
      background: rgba(255,255,255,.96); color: #111;
      box-shadow: 0 2px 10px rgba(0,0,0,.12);
      font: 500 12px/1 "Zen Kaku Gothic New", system-ui, sans-serif;
      transform: translate(-50%, -60px); opacity: 0;
      pointer-events: none;
    }
    .ptr-arrow { display: inline-block; transition: transform .2s; font-size: 14px; }
    .ptr.is-ready .ptr-arrow { transform: rotate(180deg); }
    .ptr.is-loading .ptr-arrow { animation: ptr-spin .8s linear infinite; }
    @keyframes ptr-spin { to { transform: rotate(360deg); } }
  `;
  document.head.append(css);

  const ind = document.createElement("div");
  ind.className = "ptr";
  ind.setAttribute("aria-hidden", "true");
  ind.innerHTML = '<span class="ptr-arrow">↓</span><span class="ptr-text">引っ張って更新</span>';
  const text = ind.querySelector(".ptr-text");
  const arrow = ind.querySelector(".ptr-arrow");
  document.addEventListener("DOMContentLoaded", () => document.body.append(ind));

  let startY = 0, startX = 0, pull = 0, active = false, loading = false;

  const show = (d) => {
    ind.style.transition = "none";
    ind.style.opacity = Math.min(1, d / 40);
    ind.style.transform = `translate(-50%, ${Math.min(d, MAX) * 0.8 - 20}px)`;
    const ready = d >= THRESHOLD;
    ind.classList.toggle("is-ready", ready);
    text.textContent = ready ? "離すと更新" : "引っ張って更新";
  };
  const hide = () => {
    ind.style.transition = "transform .25s, opacity .25s";
    ind.style.opacity = 0;
    ind.style.transform = "translate(-50%, -60px)";
    ind.classList.remove("is-ready");
  };

  document.addEventListener("touchstart", (e) => {
    if (loading || e.touches.length !== 1) return;
    const t = e.target;
    // 3D写真の上・開いている一覧の中では使わない
    if (t.closest && (t.closest("#stage") || t.closest(".overlay:not([hidden])"))) return;
    if ((window.scrollY || document.documentElement.scrollTop) > 0) return;
    active = true; pull = 0;
    startY = e.touches[0].clientY; startX = e.touches[0].clientX;
  }, { passive: true });

  document.addEventListener("touchmove", (e) => {
    if (!active) return;
    const dy = e.touches[0].clientY - startY, dx = e.touches[0].clientX - startX;
    if (dy <= 0 || Math.abs(dx) > Math.abs(dy)) { if (pull === 0) active = false; return; }
    pull = Math.min(MAX, dy * 0.55);          // 引くほど重くなる
    e.preventDefault();                       // ブラウザの跳ね返りを止める
    show(pull);
  }, { passive: false });

  const end = async () => {
    if (!active) return;
    active = false;
    if (pull < THRESHOLD) { hide(); pull = 0; return; }
    loading = true;
    ind.classList.remove("is-ready");
    ind.classList.add("is-loading");
    arrow.textContent = "↻";
    text.textContent = "更新中…";
    // 写真データを取り直してから再読み込み（キャッシュの古いデータが出ないように）
    // ページが実際に読み込んでいる URL（?v= 付き）をそのまま取り直す
    const data = document.querySelector('script[src*="data/diary.js"]');
    try {
      if (data) await fetch(data.src, { cache: "reload" });
    } catch (_) { /* オフラインなどは気にせず再読み込み */ }
    location.reload();
  };
  document.addEventListener("touchend", end);
  document.addEventListener("touchcancel", () => { active = false; hide(); });
})();
