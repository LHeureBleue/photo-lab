#!/usr/bin/env python3
"""
「今日」に画像を1枚追加する。

使い方（archive-site フォルダで）:
    python3 tools/add_diary.py ~/Desktop/photo.jpg
    python3 tools/add_diary.py ~/Desktop/photo.jpg -t "見出し" -m "ひとこと"
    python3 tools/add_diary.py ~/Desktop/photo.jpg -d 2026-11-30   # 日付を指定
    python3 tools/add_diary.py ~/Desktop/photo.jpg -c roll         # 表紙での反り方を指定

やること:
  1. 画像を images/diary/<年>/<日付>.<拡張子> にコピー
     （同じ日に2枚目なら <日付>-2 のように番号を付ける）
  2. macOS なら長辺 2000px を超える写真だけ縮小（sips を使用。--no-resize で無効）
  3. data/diary.js の先頭に1行追加
"""
import argparse
import datetime as dt
import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "diary.js"
MARKER = "// ↓ この行の下に新しい記事が追加されます"
CURLS = ["bow", "bow-short", "corner", "roll", "wave", "twist", "flat"]  # photo3d.js の CURL と同じ
RESIZABLE = {".jpg", ".jpeg", ".png", ".heic", ".tif", ".tiff"}
MAX_SIDE = 2000


def image_size(path: Path) -> tuple[int, int]:
    """画像の (幅, 高さ) px。sips で読めなければ (0, 0)"""
    if not shutil.which("sips"):
        return 0, 0
    out = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", str(path)],
                         capture_output=True, text=True).stdout
    vals = {l.split(":")[0].strip(): l.split(":")[1].strip() for l in out.splitlines() if "pixel" in l}
    try:
        return int(vals["pixelWidth"]), int(vals["pixelHeight"])
    except (KeyError, ValueError):
        return 0, 0


def long_side(path: Path) -> int:
    return max(image_size(path))


def main() -> None:
    ap = argparse.ArgumentParser(description="「今日」に画像を追加する")
    ap.add_argument("image", type=Path, help="追加する画像ファイル")
    ap.add_argument("-d", "--date", default=dt.date.today().isoformat(), help="日付 YYYY-MM-DD（省略時は今日）")
    ap.add_argument("-t", "--title", default="", help="見出し")
    ap.add_argument("-m", "--text", default="", help="ひとこと（改行は \\n）")
    ap.add_argument("-c", "--curl", choices=CURLS, help="表紙での反り方（省略時は自動）")
    ap.add_argument("--no-resize", action="store_true", help="縮小しない")
    args = ap.parse_args()

    src = args.image.expanduser()
    if not src.is_file():
        sys.exit(f"画像が見つかりません: {src}")
    try:
        date = dt.date.fromisoformat(args.date).isoformat()
    except ValueError:
        sys.exit(f"日付は YYYY-MM-DD で指定してください: {args.date}")

    lines = DATA.read_text(encoding="utf-8").splitlines(keepends=True)
    at = next((i for i, l in enumerate(lines) if l.startswith(MARKER)), None)
    if at is None:
        sys.exit(f"{DATA} に目印の行（{MARKER}…）が見つかりません")

    ext = src.suffix.lower()
    # HEIC はブラウザで表示できないので JPEG に変換する
    out_ext = ".jpg" if ext == ".heic" else ext
    folder = ROOT / "images" / "diary" / date[:4]
    folder.mkdir(parents=True, exist_ok=True)
    entry_id, n = date, 1
    while list(folder.glob(entry_id + ".*")):
        n += 1
        entry_id = f"{date}-{n}"
    dest = folder / (entry_id + out_ext)

    # 長辺が MAX_SIDE より大きいときだけ縮小する（小さい写真は拡大しない）
    shrink = (not args.no_resize and ext in RESIZABLE and shutil.which("sips")
              and long_side(src) > MAX_SIDE)
    if ext == ".heic" or shrink:
        cmd = ["sips"]
        if ext == ".heic":
            cmd += ["-s", "format", "jpeg"]
        if shrink:
            cmd += ["-Z", str(MAX_SIDE)]
        cmd += [str(src), "--out", str(dest)]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)
    else:
        shutil.copy2(src, dest)

    entry = {
        "id": entry_id,
        "date": date,
        "image": dest.relative_to(ROOT).as_posix(),
        "title": args.title,
        "text": args.text.replace("\\n", "\n"),
        "src": src.name,                # 元にした写真のファイル名（並べ替えや確認用）
    }
    w, h = image_size(dest)
    if w and h:
        entry["w"], entry["h"] = w, h   # 読み込み前から写真の場所を確保するため
    if args.curl:
        entry["curl"] = args.curl
    lines.insert(at + 1, json.dumps(entry, ensure_ascii=False) + ",\n")
    DATA.write_text("".join(lines), encoding="utf-8")

    print(f"追加しました: {entry['image']}")
    print(f"表示URL: diary.html?d={entry_id}")


if __name__ == "__main__":
    main()
