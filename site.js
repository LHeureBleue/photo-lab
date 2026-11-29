/*
 * 下層ページ共通の処理
 *   - ヘッダー・ナビ・フッターを site.config.js から組み立てる
 *   - 非公開ページは「準備中」に差し替える（?preview で中身を確認できる）
 *   - 「今日」「今日の一覧」を data/diary.js から描く
 */
(() => {
  const SITE = window.SITE;
  const DIARY = (window.DIARY || []).slice().sort((a, b) =>
    a.date === b.date ? 0 : (a.date < b.date ? 1 : -1));  // 同じ日は diary.js の並び順のまま
  const slug = document.body.dataset.page;
  const page = SITE.pages.find((p) => p.slug === slug);
  const params = new URLSearchParams(location.search);
  const preview = params.has("preview");

  const el = (tag, attrs = {}, text) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (text != null) e.textContent = text;
    return e;
  };

  /* ---------- ヘッダー / ナビ / フッター ---------- */
  const header = el("header", { class: "p-header" });
  const logo = el("a", { href: "./", class: "p-logo" });
  logo.append(el("span", { class: "p-logo-en" }, SITE.nameEn), el("span", { class: "p-logo-ja" }, SITE.name));
  const nav = el("nav", { class: "p-nav", "aria-label": "サイト内" });
  const ul = el("ul");
  SITE.pages.filter((p) => p.public || (preview && p.slug === slug)).forEach((p) => {
    const a = el("a", { href: p.href }, p.title);
    if (p.slug === slug) a.setAttribute("aria-current", "page");
    if (!p.public) a.classList.add("is-private");
    const li = el("li"); li.append(a); ul.append(li);
  });
  nav.append(ul);
  header.append(logo, nav);
  document.body.prepend(header);
  document.body.append(el("footer", { class: "p-footer" }, `©${SITE.nameEn} Digital Archive`));

  if (page) document.title = `${page.title} – ${SITE.name}`;

  /* ---------- 非公開ページ ---------- */
  const main = document.querySelector("main");
  if (page && !page.public) {
    const robots = el("meta", { name: "robots", content: "noindex, nofollow" });
    document.head.append(robots);
    if (!preview) {
      main.innerHTML = "";
      main.append(el("h1", { class: "p-title" }, page.title),
        el("p", { class: "p-lead" }, "このページは準備中です。"));
      return;
    }
    main.prepend(el("p", { class: "p-preview-note" },
      "プレビュー表示中（非公開）。公開するには site.config.js でこのページを public: true にしてください。"));
  }

  /* ---------- 日付の表記 ---------- */
  const W = ["日", "月", "火", "水", "木", "金", "土"];
  const fmt = (d) => {
    const [y, m, dd] = d.split("-").map(Number);
    const w = W[new Date(y, m - 1, dd).getDay()];
    return `${y}.${String(m).padStart(2, "0")}.${String(dd).padStart(2, "0")} (${w})`;
  };

  /* ---------- 今日 ----------
   * diary.html        … 新しい順に縦に並べる（PER_PAGE 件ずつ。続きは ?page=2 …）
   * diary.html?d=<id> … その日の1件だけ（前の日 / 次の日で移動）
   */
  const PER_PAGE = 10;

  function entryEl(entry, single) {
    const art = el("article", { class: "d-entry", id: entry.id });
    const date = el("time", { class: "d-date", datetime: entry.date }, fmt(entry.date));
    if (single) art.append(date);
    else { const a = el("a", { href: `diary.html?d=${entry.id}` }); a.append(date); art.append(a); }
    if (entry.title) art.append(el(single ? "h1" : "h2", { class: "d-title" }, entry.title));
    const fig = el("figure", { class: "d-figure" });
    const img = el("img", { src: entry.image, alt: entry.title || fmt(entry.date), loading: single ? "eager" : "lazy" });
    if (entry.w && entry.h) { img.width = entry.w; img.height = entry.h; }   // 読み込み前から場所を確保
    fig.append(img);
    art.append(fig);
    if (entry.text) {
      const p = el("p", { class: "d-text" });
      entry.text.split("\n").forEach((line, k) => { if (k) p.append(el("br")); p.append(line); });
      art.append(p);
    }
    return art;
  }

  if (slug === "diary") {
    if (!DIARY.length) { main.append(el("p", { class: "p-lead" }, "まだ記事がありません。")); return; }
    const id = params.get("d");
    const i = DIARY.findIndex((e) => e.id === id);

    if (i >= 0) {
      // 1件表示
      const entry = DIARY[i];
      const art = entryEl(entry, true);
      // 写真1枚ずつ送る。順番は「今日の一覧」・表紙と同じ（一覧で次に並んでいる写真が「次」）
      const pager = el("nav", { class: "d-pager", "aria-label": "前後の写真" });
      const prev = DIARY[i - 1], next = DIARY[i + 1];
      pager.append(
        prev ? el("a", { href: `diary.html?d=${prev.id}`, rel: "prev" }, "← 前の写真") : el("span"),
        el("span", { class: "d-pager-mid" }),
        next ? el("a", { href: `diary.html?d=${next.id}`, rel: "next" }, "次の写真 →") : el("span"),
      );
      pager.children[1].append(
        el("a", { href: "diary-all.html" }, "一覧"),
        el("span", { class: "d-page-no" }, `${i + 1} / ${DIARY.length}`),
      );
      art.append(pager);
      main.append(art);
      document.addEventListener("keydown", (e) => {
        if (e.key === "ArrowLeft" && prev) location.href = `diary.html?d=${prev.id}`;
        if (e.key === "ArrowRight" && next) location.href = `diary.html?d=${next.id}`;
      });
      document.title = `${entry.title || fmt(entry.date)} – ${SITE.name}`;
    } else {
      // 縦に並べる
      const pages = Math.ceil(DIARY.length / PER_PAGE);
      const n = Math.min(pages, Math.max(1, parseInt(params.get("page"), 10) || 1));
      const feed = el("div", { class: "d-feed" });
      DIARY.slice((n - 1) * PER_PAGE, n * PER_PAGE).forEach((e) => feed.append(entryEl(e, false)));
      main.append(feed);
      const pager = el("nav", { class: "d-pager", "aria-label": "ページ" });
      pager.append(
        n > 1 ? el("a", { href: n === 2 ? "diary.html" : `diary.html?page=${n - 1}` }, "← 新しい写真") : el("span"),
        el("span", { class: "d-page-no" }, `${n} / ${pages}`),
        n < pages ? el("a", { href: `diary.html?page=${n + 1}` }, "古い写真 →") : el("span"),
      );
      main.append(pager);
    }
  }

  /* ---------- 今日の一覧 ---------- */
  if (slug === "diary-all") {
    main.append(el("p", { class: "p-lead" }, `全 ${DIARY.length} 件`));
    const groups = new Map();
    DIARY.forEach((e) => {
      const key = e.date.slice(0, 7);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(e);
    });
    for (const [ym, list] of groups) {
      const [y, m] = ym.split("-");
      const sec = el("section", { class: "d-month" });
      sec.append(el("h2", {}, `${y}年${Number(m)}月`));
      // 同じ日の写真はまとめ、日付は見出しとして1回だけ出す
      let grid = null, lastDate = null;
      list.forEach((e) => {
        if (e.date !== lastDate) {
          lastDate = e.date;
          sec.append(el("h3", { class: "d-day" }, fmt(e.date)));
          grid = el("ul", { class: "d-grid" });
          sec.append(grid);
        }
        const a = el("a", { href: `diary.html?d=${e.id}`, "aria-label": e.title || fmt(e.date) });
        a.append(el("img", { src: e.image, alt: "", loading: "lazy" }));
        if (e.title) a.append(el("span", { class: "d-g-title" }, e.title));
        const li = el("li"); li.append(a); grid.append(li);
        if (e.w && e.h) li.style.setProperty("--ar", (e.w / e.h).toFixed(4));   // 写真の縦横比
      });
      main.append(sec);
    }
  }
})();
