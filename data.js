/*
 * 作品データ
 * ------------------------------------------------------------
 * 1件 = 1つのハンコ。並び順がそのまま表示順になります。
 *
 *   id     : URL (#id) に使う英数字
 *   name   : 作品名
 *   year   : 制作年
 *   size   : [幅, 奥行き, 高さ] (mm)
 *   place  : 掲出先
 *   text   : 詳細ページの説明文
 *   model  : 3Dスキャンした .glb のパス (例: "models/egao.glb")
 *            指定すると、そのモデルが表示されます。
 *   thumb  : 2D一覧に使う画像 (model を使う場合に指定)
 *   draw   : model が無いときに使うサンプル図柄 (canvas に白で描く = 盛り上がる部分)
 *            ※本物のスキャンデータに差し替えたら不要です。
 */

window.ARCHIVE_ITEMS = [
  {
    id: "nikoniko", name: "にこにこ", year: "2019", size: [40, 40, 14], place: "不明",
    text: "サンプルの図柄です。丸い顔のハンコ。",
    draw(c, w, h) {
      c.lineWidth = w * 0.06;
      c.beginPath(); c.arc(w / 2, h / 2, w * 0.36, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.arc(w * 0.38, h * 0.42, w * 0.045, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(w * 0.62, h * 0.42, w * 0.045, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(w / 2, h * 0.52, w * 0.18, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    }
  },
  {
    id: "neko", name: "ねこ", year: "2020", size: [44, 42, 12], place: "個人蔵",
    text: "サンプルの図柄です。耳のとがった猫。",
    draw(c, w, h) {
      c.lineWidth = w * 0.05; c.lineJoin = "round";
      c.beginPath();
      c.moveTo(w * 0.2, h * 0.8); c.lineTo(w * 0.2, h * 0.32); c.lineTo(w * 0.33, h * 0.16);
      c.lineTo(w * 0.42, h * 0.3); c.lineTo(w * 0.58, h * 0.3); c.lineTo(w * 0.67, h * 0.16);
      c.lineTo(w * 0.8, h * 0.32); c.lineTo(w * 0.8, h * 0.8); c.closePath(); c.stroke();
      c.fillRect(w * 0.33, h * 0.46, w * 0.08, h * 0.04);
      c.fillRect(w * 0.59, h * 0.46, w * 0.08, h * 0.04);
      c.beginPath(); c.moveTo(w * 0.46, h * 0.58); c.lineTo(w * 0.54, h * 0.58); c.lineTo(w * 0.5, h * 0.63); c.fill();
      c.lineWidth = w * 0.02;
      [[0.06, 0.6], [0.06, 0.68]].forEach(([x, y]) => {
        c.beginPath(); c.moveTo(w * x, h * (y - 0.02)); c.lineTo(w * 0.36, h * y); c.stroke();
        c.beginPath(); c.moveTo(w * (1 - x), h * (y - 0.02)); c.lineTo(w * 0.64, h * y); c.stroke();
      });
    }
  },
  {
    id: "yama", name: "やまとおひさま", year: "2018", size: [60, 40, 10], place: "年賀状",
    text: "サンプルの図柄です。横長のハンコ。",
    draw(c, w, h) {
      c.lineWidth = h * 0.05;
      c.strokeRect(w * 0.05, h * 0.08, w * 0.9, h * 0.84);
      c.beginPath(); c.arc(w * 0.72, h * 0.34, h * 0.13, 0, Math.PI * 2); c.fill();
      c.beginPath();
      c.moveTo(w * 0.08, h * 0.88); c.lineTo(w * 0.34, h * 0.32); c.lineTo(w * 0.52, h * 0.66);
      c.lineTo(w * 0.62, h * 0.5); c.lineTo(w * 0.9, h * 0.88); c.closePath(); c.fill();
    }
  },
  {
    id: "warai", name: "笑", year: "不明", size: [38, 38, 15], place: "不明",
    text: "サンプルの図柄です。文字のハンコ（鏡文字で彫られています）。",
    draw(c, w, h) {
      c.lineWidth = w * 0.05;
      c.beginPath(); c.arc(w / 2, h / 2, w * 0.42, 0, Math.PI * 2); c.stroke();
      c.font = `700 ${w * 0.56}px "Zen Kurenaido", serif`;
      c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText("笑", w / 2, h * 0.53);
    }
  },
  {
    id: "sakana", name: "さかな", year: "2021", size: [58, 30, 9], place: "手紙",
    text: "サンプルの図柄です。",
    draw(c, w, h) {
      c.beginPath();
      c.moveTo(w * 0.12, h * 0.5);
      c.quadraticCurveTo(w * 0.4, h * 0.05, w * 0.72, h * 0.5);
      c.quadraticCurveTo(w * 0.4, h * 0.95, w * 0.12, h * 0.5); c.fill();
      c.beginPath(); c.moveTo(w * 0.7, h * 0.5); c.lineTo(w * 0.9, h * 0.22); c.lineTo(w * 0.9, h * 0.78); c.fill();
      c.globalCompositeOperation = "destination-out";
      c.beginPath(); c.arc(w * 0.26, h * 0.44, h * 0.05, 0, Math.PI * 2); c.fill();
      c.lineWidth = h * 0.04;
      c.beginPath(); c.arc(w * 0.38, h * 0.5, h * 0.18, -0.4 * Math.PI, 0.4 * Math.PI); c.stroke();
      c.globalCompositeOperation = "source-over";
    }
  },
  {
    id: "hoshi", name: "ほし", year: "2017", size: [36, 36, 13], place: "ノート",
    text: "サンプルの図柄です。",
    draw(c, w, h) {
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? w * 0.18 : w * 0.42;
        const a = -Math.PI / 2 + i * Math.PI / 5;
        c.lineTo(w / 2 + Math.cos(a) * r, h * 0.53 + Math.sin(a) * r);
      }
      c.closePath(); c.fill();
    }
  },
  {
    id: "nami", name: "なみ", year: "2022", size: [50, 50, 11], place: "ブックカバー",
    text: "サンプルの図柄です。",
    draw(c, w, h) {
      c.lineWidth = w * 0.045; c.lineCap = "round";
      for (let row = 0; row < 4; row++) {
        const y = h * (0.22 + row * 0.19);
        c.beginPath();
        for (let x = 0; x <= 1.0001; x += 0.01) {
          c.lineTo(w * (0.08 + x * 0.84), y + Math.sin(x * Math.PI * 4 + row) * h * 0.05);
        }
        c.stroke();
      }
    }
  },
  {
    id: "ouchi", name: "おうち", year: "2023", size: [42, 46, 12], place: "引っ越しはがき",
    text: "サンプルの図柄です。",
    draw(c, w, h) {
      c.lineWidth = w * 0.05; c.lineJoin = "round";
      c.beginPath(); c.moveTo(w * 0.12, h * 0.45); c.lineTo(w * 0.5, h * 0.12); c.lineTo(w * 0.88, h * 0.45); c.stroke();
      c.strokeRect(w * 0.22, h * 0.42, w * 0.56, h * 0.46);
      c.fillRect(w * 0.43, h * 0.62, w * 0.14, h * 0.26);
      c.fillRect(w * 0.29, h * 0.5, w * 0.1, h * 0.09);
      c.fillRect(w * 0.61, h * 0.5, w * 0.1, h * 0.09);
    }
  },
  {
    id: "logo", name: "ハンコ資料室", year: "2024", size: [90, 32, 11], place: "当サイト",
    text: "サンプルの図柄です。サイト名のハンコ。",
    draw(c, w, h) {
      c.lineWidth = h * 0.06;
      c.strokeRect(w * 0.03, h * 0.1, w * 0.94, h * 0.8);
      c.font = `${h * 0.48}px "Zen Kurenaido", serif`;
      c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText("ハンコ資料室", w / 2, h * 0.53);
    }
  }
];
