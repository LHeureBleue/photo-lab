# データの置き場所と形

サイトは「データ」と「見た目」に分かれています。

- **データ**（このフォルダと `images/diary/`、`site.config.js`）… 管理アプリやツールが読み書きする
- **見た目**（`*.html`、`*.css`、`main.js`、`site.js`、`photo3d.js` など）… 管理アプリは触らない

見た目をどれだけ作り変えても、下の形さえ守ればデータはそのまま使えます。
項目を増やすときは、このファイルにも書き足してください。

## data/diary.js —「今日」の記事

`window.DIARY = [ ... ]` に、1行1件で並べます。新しいものが上。
`// ↓ この行の下に…` の目印の行は、追加スクリプトが使うので消さないでください。

| 項目 | 必須 | 内容 |
|---|---|---|
| `id` | ○ | URL に使う名前（`diary.html?d=<id>`）。画像のファイル名と同じ。例 `2026-11-29-3` |
| `date` | ○ | 日付 `YYYY-MM-DD` |
| `image` | ○ | 表示・3D用の画像（長辺 2048px 以下、メタデータなし） |
| `thumb` |  | 一覧用の画像（長辺 600px）。なければ `image` を使う |
| `title` |  | 見出し。空でもよい |
| `text` |  | ひとこと。改行は `\n` |
| `w`, `h` |  | `image` の幅・高さ(px) |
| `src` |  | 元にした写真のファイル名（`photo-originals` の中） |
| `exif` |  | 安全な撮影情報だけ。`camera` `lens` `f` `shutter` `iso` `focal` `taken`。位置情報は入れない |
| `curl` |  | 表紙での反り方。`bow` `bow-short` `corner` `roll` `wave` `twist` `flat`。なければ自動 |

同じ日付の記事は、ファイルに書かれた順に並びます。

## data/cover.js — 表紙に出す写真と順番

`window.COVER = ["<id>", ...]`。表紙の3D表示はこの順に回る。空なら、すべての写真を新しい順に。
管理アプリの ★ で選び、「表紙の順番」で並べ替える。非表示・削除した写真は自動で外れる。

## data/jukebox.js — 表紙のジュークボックスに並べる写真と順番

`window.JUKEBOX_LIST = ["<id>", ...]`（64枚まで）。円盤にはこの順に並ぶ。空なら、表紙の写真を新しい順に64枚。
管理アプリの「ジュークボックス」で選ぶ。非表示・削除した写真は自動で外れる。

## data/pages.js — 文章のページの本文

`window.PAGES = { "<slug>": "本文", ... }`。slug は `site.config.js` のページの slug と同じ。
ページの名前と公開・非公開は `site.config.js` で決めます。

本文の書き方:

- 空行 … 段落の区切り
- `## 見出し` … 小見出し
- `[文字](URL)` … リンク（http・https・mailto・サイト内のページ）
- 段落の中の改行 … そのまま改行になる

## site.config.js — ページ一覧と公開設定

`pages` の並び順がナビの順番。`public: false` のページはナビに出さず「準備中」と表示します。

## 画像

| 場所 | 中身 |
|---|---|
| `images/diary/<年>/<id>.jpg` | 表示・3D用 |
| `images/diary/<年>/thumb/<id>.jpg` | 一覧用 |
| `../photo-originals/<年>/<年月日>/` | 元の写真（サイトの外。GitHub には上げない） |

画像は `tools/add_diary.py` で作ります（共通処理は `tools/imaging.py`）。
サムネイルが足りないときは `python3 tools/make_thumbs.py`。
