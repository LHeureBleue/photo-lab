#!/usr/bin/env python3
"""
撮影情報（exif）を、元の写真（../photo-originals）から読み直して data/diary.js に書く。
撮影情報の機能を入れる前に追加した記事や、表記を直したいときに使う。
非表示の記事（hidden/entries.json）も同じように直す。

使い方（archive-site フォルダで）:
    python3 tools/fill_exif.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import diary_data  # noqa: E402
from imaging import open_image, safe_exif  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
ORIGINALS = ROOT.parent / "photo-originals"
HIDDEN = ROOT / "hidden" / "entries.json"


def fill(entries: list[dict]) -> tuple[int, list[str]]:
    done, missing = 0, []
    for e in entries:
        src = e.get("src")
        found = sorted(ORIGINALS.glob(f"*/*/{src}")) if src else []
        if not found:
            missing.append(e["id"])
            continue
        ex = safe_exif(open_image(found[0]))
        if ex:
            e["exif"] = ex
            done += 1
    return done, missing


def main() -> None:
    entries = diary_data.read()
    n, missing = fill(entries)
    diary_data.write(entries)
    print(f"公開中: {n} 件の撮影情報を書きました")
    if HIDDEN.is_file():
        hidden = json.loads(HIDDEN.read_text(encoding="utf-8"))
        m, miss2 = fill(hidden)
        HIDDEN.write_text(json.dumps(hidden, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"非表示: {m} 件の撮影情報を書きました")
        missing += miss2
    if missing:
        print("元の写真が見つからなかった記事:", ", ".join(missing))


if __name__ == "__main__":
    main()
