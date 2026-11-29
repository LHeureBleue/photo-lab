#!/usr/bin/env python3
"""
一覧用サムネイルがない記事について作り、data/diary.js に thumb を書き足す。

使い方（archive-site フォルダで）:
    python3 tools/make_thumbs.py            # 足りないものだけ作る
    python3 tools/make_thumbs.py --force    # すべて作り直す
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from imaging import THUMB_QUALITY, THUMB_SIDE, open_image, save_resized  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "diary.js"


def thumb_path(image: str) -> str:
    """images/diary/2026/2026-11-29.jpg → images/diary/2026/thumb/2026-11-29.jpg"""
    p = Path(image)
    return (p.parent / "thumb" / (p.stem + ".jpg")).as_posix()


def main() -> None:
    ap = argparse.ArgumentParser(description="一覧用サムネイルを作る")
    ap.add_argument("--force", action="store_true", help="すべて作り直す")
    args = ap.parse_args()

    lines = DATA.read_text(encoding="utf-8").splitlines(keepends=True)
    made = 0
    for k, line in enumerate(lines):
        s = line.strip()
        if not s.startswith("{"):
            continue
        entry = json.loads(s.rstrip(","))
        thumb = entry.get("thumb") or thumb_path(entry["image"])
        if args.force or not (ROOT / thumb).is_file():
            save_resized(open_image(ROOT / entry["image"]), ROOT / thumb, THUMB_SIDE, THUMB_QUALITY)
            made += 1
        entry["thumb"] = thumb
        lines[k] = json.dumps(entry, ensure_ascii=False) + ",\n"
    DATA.write_text("".join(lines), encoding="utf-8")
    print(f"サムネイルを {made} 枚作りました")


if __name__ == "__main__":
    main()
