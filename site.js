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
  nav.id = "siteMenu";

  // スマホ：丸い3本線ボタンでメニューを開閉（PC では横並びのまま、ボタンは出さない）
  const menuBtn = el("button", {
    type: "button", class: "p-menu-btn",
    "aria-controls": "siteMenu", "aria-expanded": "false", "aria-label": "メニューを開く",
  });
  menuBtn.innerHTML = '<span class="p-menu-ico" aria-hidden="true"><i></i><i></i><i></i></span>';
  const setMenu = (open) => {
    document.body.classList.toggle("menu-open", open);
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.setAttribute("aria-label", open ? "メニューを閉じる" : "メニューを開く");
  };
  menuBtn.addEventListener("click", () => setMenu(!document.body.classList.contains("menu-open")));
  nav.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("click", (e) => {   // パネルの外を押したら閉じる
    if (document.body.classList.contains("menu-open") && !e.target.closest(".p-nav, .p-menu-btn")) setMenu(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.body.classList.contains("menu-open")) { setMenu(false); menuBtn.focus(); }
  });
  window.addEventListener("pageshow", () => setMenu(false));   // 戻るボタンで戻ったとき開いたままにしない

  header.append(logo, menuBtn, nav);
  document.body.prepend(header);
  document.body.append(el("footer", { class: "p-footer" }, `© 2026 ${SITE.nameEn}`));

  if (page) document.title = `${page.title} – ${SITE.name}`;

  const main = document.querySelector("main");

  /* ---------- 文章のページ（About・Profile など） ----------
   * 本文は data/pages.js に書く。書き方:
   *   空行 … 段落の区切り
   *   ## 見出し … 小見出し
   *   [文字](URL) … リンク（http・https・mailto・サイト内のみ）
   *   段落の中の改行は、そのまま改行になる
   */
  const body = (window.PAGES || {})[slug];
  if (page && typeof body === "string") {
    main.innerHTML = "";
    main.append(el("h1", { class: "p-title" }, page.title));
    const box = el("div", { class: "p-body" });
    const inline = (parent, text) => {
      const re = /\[([^\]]+)\]\(([^)\s]+)\)/g;
      let last = 0, m;
      const plain = (t) => t.split("\n").forEach((line, k) => { if (k) parent.append(el("br")); parent.append(line); });
      while ((m = re.exec(text))) {
        plain(text.slice(last, m.index));
        const href = m[2];
        if (/^(https?:|mailto:|[\w./?#=&-]+$)/i.test(href) && !/^javascript:/i.test(href)) {
          const a = el("a", { href }, m[1]);
          if (/^https?:/i.test(href)) { a.target = "_blank"; a.rel = "noopener"; }
          parent.append(a);
        } else plain(m[0]);
        last = re.lastIndex;
      }
      plain(text.slice(last));
    };
    body.trim().split(/\n\s*\n/).forEach((block) => {
      const b = block.trim();
      if (b.startsWith("## ")) { box.append(el("h2", {}, b.slice(3).trim())); return; }
      const p = el("p"); inline(p, b); box.append(p);
    });
    main.append(box);
  }

  /* ---------- Contact：SNS のアイコン ----------
   * リンク先は site.config.js の social に書く。
   * url が空のものは出さない（?preview を付けると薄く表示して位置を確認できる）
   */
  const ICONS = {
    instagram:
      '<rect x="3.5" y="3.5" width="41" height="41" rx="11.5"/>' +
      '<circle cx="24" cy="24" r="9.5"/>' +
      '<circle cx="35.6" cy="12.4" r="1.6" class="fill"/>',
    x:
      // X のロゴを線だけで描く（太い斜め線は輪郭、細い斜め線は1本線）
      '<path d="M5 4.5h11.2l26.8 39H31.8z"/>' +
      '<path d="M42.4 4.5 27.3 21.7M5.6 43.5l15.4-17.6"/>',
  };
  if (slug === "contact") {
    const links = (SITE.social || []).filter((s) => ICONS[s.icon] && (s.url || preview));
    if (links.length) {
      const list = el("ul", { class: "p-social", "aria-label": "SNS" });
      links.forEach((s) => {
        const a = el("a", { class: "p-social-link", "aria-label": s.label || s.icon });
        if (s.url) { a.href = s.url; a.target = "_blank"; a.rel = "noopener"; }
        else { a.classList.add("is-empty"); a.title = "site.config.js で URL を設定してください"; }
        a.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${ICONS[s.icon]}</svg>`;
        const li = el("li"); li.append(a); list.append(li);
      });
      main.append(list);
    }
  }

  /* ---------- 非公開ページ ---------- */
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
      // 空行で段落を分け、段落の中の改行はそのまま改行に（文章のページと同じ書き方）
      const box = el("div", { class: "d-text" });
      entry.text.trim().split(/\n\s*\n/).forEach((block) => {
        const p = el("p");
        block.split("\n").forEach((line, k) => { if (k) p.append(el("br")); p.append(line); });
        box.append(p);
      });
      art.append(box);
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
      art.classList.add("d-single");
      // 写真1枚ずつ送る。順番は「今日の一覧」・表紙と同じ（一覧で次に並んでいる写真が「次」）
      // 写真は高さ固定の枠に収めるので、縦でも横でもボタンの位置は変わらない
      const prev = DIARY[i - 1], next = DIARY[i + 1];
      const go = (e) => { if (e) location.href = `diary.html?d=${e.id}`; };
      const arrow = (target, rel, label, mark) => {
        const a = el(target ? "a" : "span", { class: "d-arrow", "aria-label": label }, mark);
        if (target) { a.href = `diary.html?d=${target.id}`; a.rel = rel; }
        else a.setAttribute("aria-disabled", "true");
        return a;
      };
      const pager = el("nav", { class: "d-pager", "aria-label": "前後の写真" });
      const back = el("a", { href: "diary-all.html", class: "d-back" }, "一覧");
      back.append(el("span", { class: "d-page-no" }, `${i + 1} / ${DIARY.length}`));
      const arrows = el("div", { class: "d-arrows" });
      arrows.append(arrow(prev, "prev", "前の写真", "←"), arrow(next, "next", "次の写真", "→"));
      pager.append(back, arrows);
      art.querySelector(".d-figure").after(pager);   // 写真のすぐ下（ひとことはその下）
      main.append(art);
      document.addEventListener("keydown", (e) => {
        if (e.key === "ArrowLeft") go(prev);
        if (e.key === "ArrowRight") go(next);
      });

      // スワイプ：左へ払うと次、右へ払うと前（2本指の拡大中や縦スクロールは無視）
      const fig = art.querySelector(".d-figure");
      let sx = 0, sy = 0, multi = false;
      fig.addEventListener("touchstart", (e) => {
        multi = e.touches.length > 1;
        sx = e.touches[0].clientX; sy = e.touches[0].clientY;
      }, { passive: true });
      fig.addEventListener("touchmove", (e) => { if (e.touches.length > 1) multi = true; }, { passive: true });
      fig.addEventListener("touchend", (e) => {
        if (multi || (window.visualViewport && visualViewport.scale > 1.01)) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - sx, dy = t.clientY - sy;
        if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        go(dx < 0 ? next : prev);
      });

      // 次・前の写真を先に読んでおく（送ったときにすぐ出るように）
      [next, prev].forEach((e) => { if (e) { const im = new Image(); im.src = e.image; } });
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
    const items = DIARY;
    main.append(el("p", { class: "p-lead" }, `全 ${items.length} 件`));
    const groups = new Map();
    items.forEach((e) => {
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
        a.append(el("img", { src: e.thumb || e.image, alt: "", loading: "lazy" }));   // 一覧は軽いサムネイル
        if (e.title) a.append(el("span", { class: "d-g-title" }, e.title));
        const li = el("li"); li.append(a); grid.append(li);
        if (e.w && e.h) li.style.setProperty("--ar", (e.w / e.h).toFixed(4));   // 写真の縦横比
      });
      main.append(sec);
    }
  }
})();
