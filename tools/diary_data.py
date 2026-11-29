"""
「今日」の記事データ（data/diary.js）を読み書きする共通処理。
add_diary.py と管理アプリ（../site-admin）の両方から使う。

data/diary.js の形は data/README.md を参照。
"""
from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path

from imaging import (DISPLAY_QUALITY, DISPLAY_SIDE, THUMB_QUALITY, THUMB_SIDE,
                     open_image, safe_exif, save_resized)

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "diary.js"
MARKER = "// ↓ この行の下に新しい記事が追加されます"
CURLS = ["bow", "bow-short", "corner", "roll", "wave", "twist", "flat"]  # photo3d.js の CURL と同じ
# 1行に書くときの項目の順番（読みやすさのため。順番が違っても動く）
ORDER = ["id", "date", "image", "thumb", "title", "text", "w", "h", "src", "exif", "curl"]


def parse(text: str) -> tuple[list[str], list[dict], list[str]]:
    """diary.js の中身を (目印までの行, 記事の一覧, 末尾の行) に分ける"""
    lines = text.splitlines(keepends=True)
    at = next((i for i, l in enumerate(lines) if l.startswith(MARKER)), None)
    if at is None:
        raise ValueError(f"data/diary.js に目印の行（{MARKER}…）が見つかりません")
    head, entries, tail = lines[: at + 1], [], []
    for l in lines[at + 1:]:
        s = l.strip()
        if tail or s.startswith("]"):
            tail.append(l)
        elif s.startswith("{"):
            entries.append(json.loads(s.rstrip(",")))
    return head, entries, tail


def read(path: Path = DATA) -> list[dict]:
    return parse(path.read_text(encoding="utf-8"))[1]


def _ordered(e: dict) -> dict:
    out = {k: e[k] for k in ORDER if k in e}
    out.update({k: v for k, v in e.items() if k not in out})
    return out


def write(entries: list[dict], path: Path = DATA) -> None:
    """新しい日付が上になるよう並べて書く（同じ日付の中の順番はそのまま）"""
    head, _, tail = parse(path.read_text(encoding="utf-8"))
    entries = sorted(entries, key=lambda e: e["date"], reverse=True)   # 安定ソート
    body = [json.dumps(_ordered(e), ensure_ascii=False) + ",\n" for e in entries]
    text = "".join(head + body + (tail or ["];\n"]))
    # 書きかけで壊れないよう、一時ファイルに書いてから置き換える
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".diary-", suffix=".js")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(tmp, path)


def new_id(date: str, taken: set[str] | None = None) -> str:
    """その日付でまだ使われていない id（2枚目からは -2, -3 …）"""
    folder = ROOT / "images" / "diary" / date[:4]
    taken = taken or set()
    entry_id, n = date, 1
    while entry_id in taken or list(folder.glob(entry_id + ".*")):
        n += 1
        entry_id = f"{date}-{n}"
    return entry_id


def used_ids(entries: list[dict]) -> set[str]:
    """今ある記事と、これまでに一度でも使った id。
    消した写真の id を使い回すと、古いリンクやスマホに残った画像が別の写真を指してしまうため、
    git の履歴に一度でも出てきた画像の名前は使わない。"""
    import subprocess
    ids = {e["id"] for e in entries}
    try:
        r = subprocess.run(["git", "-c", "core.quotePath=false", "log", "--all", "--format=",
                            "--name-only", "--diff-filter=A", "--", "images/diary"],
                           cwd=ROOT, capture_output=True, text=True, timeout=30)
        ids.update(Path(l).stem for l in r.stdout.splitlines() if l.endswith(".jpg"))
    except (OSError, subprocess.SubprocessError):
        pass
    return ids


def make_entry(src: Path, date: str | None = None, title: str = "", text: str = "",
               curl: str | None = None, taken_ids: set[str] | None = None) -> dict:
    """元の写真から表示用・一覧用の画像を作り、記事を1件作って返す（diary.js にはまだ書かない）。
    date を省略すると撮影日（なければ今日）。"""
    import datetime as dt

    im = open_image(src)
    exif = safe_exif(im)
    if not date:
        date = (exif.get("taken") or "")[:10] or dt.date.today().isoformat()
    date = dt.date.fromisoformat(date).isoformat()
    entry_id = new_id(date, taken_ids)
    folder = ROOT / "images" / "diary" / date[:4]
    dest = folder / (entry_id + ".jpg")
    thumb = folder / "thumb" / (entry_id + ".jpg")
    w, h = save_resized(im, dest, DISPLAY_SIDE, DISPLAY_QUALITY)
    save_resized(im, thumb, THUMB_SIDE, THUMB_QUALITY)
    entry = {
        "id": entry_id,
        "date": date,
        "image": dest.relative_to(ROOT).as_posix(),
        "thumb": thumb.relative_to(ROOT).as_posix(),
        "title": title,
        "text": text,
        "w": w, "h": h,
        "src": src.name,
    }
    if exif:
        entry["exif"] = exif
    if curl in CURLS:
        entry["curl"] = curl
    return entry


def remove_images(entry: dict) -> None:
    """記事の表示用・一覧用の画像を消す（元の写真は消さない）"""
    for key in ("image", "thumb"):
        rel = entry.get(key)
        if rel:
            p = (ROOT / rel).resolve()
            if p.is_file() and ROOT in p.parents:
                p.unlink()
