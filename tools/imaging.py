"""
公開用の画像を作る共通処理（add_diary.py・make_thumbs.py・管理アプリから使う）

- 表示・3D用: 長辺 DISPLAY_SIDE px（photo3d.js が貼る上限 2048px に合わせる）
- 一覧用サムネイル: 長辺 THUMB_SIDE px
- 公開する画像にはメタデータ（EXIF）を一切残さない。
  位置情報・カメラのシリアル番号・所有者名などが漏れないようにするため。
  カメラ名やシャッター速度など、載せても安全な情報だけを safe_exif() で取り出して
  data/diary.js に書いておく（表示するかどうかは後で選べる）。

必要なもの: Pillow（pip install Pillow）。HEIC は macOS の sips で JPEG にしてから読む。
"""
from __future__ import annotations

import shutil
import subprocess
import tempfile
from fractions import Fraction
from pathlib import Path

from PIL import Image, ImageOps

DISPLAY_SIDE = 2048
THUMB_SIDE = 600
DISPLAY_QUALITY = 90
THUMB_QUALITY = 82


def open_image(src: Path) -> Image.Image:
    """画像を開き、カメラの向き情報どおりに回転させた RGB 画像を返す"""
    if src.suffix.lower() == ".heic":
        if not shutil.which("sips"):
            raise RuntimeError("HEIC を読むには macOS の sips が必要です")
        with tempfile.TemporaryDirectory() as d:
            tmp = Path(d) / "tmp.jpg"
            subprocess.run(["sips", "-s", "format", "jpeg", str(src), "--out", str(tmp)],
                           check=True, stdout=subprocess.DEVNULL)
            im = Image.open(tmp)
            im.load()
    else:
        im = Image.open(src)
    icc = im.info.get("icc_profile")
    exif = im.getexif()
    im = ImageOps.exif_transpose(im)
    if im.mode != "RGB":
        im = im.convert("RGB")
    im.info["icc_profile"] = icc          # 色の見え方は保つ（EXIF は捨てる）
    im.info["source_exif"] = exif
    return im


def save_resized(im: Image.Image, dest: Path, side: int, quality: int) -> tuple[int, int]:
    """長辺 side px 以下に縮小して、EXIF なしの JPEG で保存。(幅, 高さ) を返す"""
    out = im.copy()
    if max(out.size) > side:
        out.thumbnail((side, side), Image.LANCZOS)
    dest.parent.mkdir(parents=True, exist_ok=True)
    kw = {"quality": quality, "optimize": True, "progressive": True}
    if im.info.get("icc_profile"):
        kw["icc_profile"] = im.info["icc_profile"]
    out.save(dest, "JPEG", **kw)          # exif を渡さない = メタデータは残らない
    return out.size


def _num(v) -> float | None:
    try:
        return float(Fraction(v)) if not isinstance(v, (int, float)) else float(v)
    except (TypeError, ValueError, ZeroDivisionError):
        return None


def safe_exif(im: Image.Image) -> dict:
    """載せても安全な撮影情報だけを取り出す（位置情報・シリアル番号などは含めない）"""
    ex = im.info.get("source_exif")
    if not ex:
        return {}
    sub = ex.get_ifd(0x8769)
    out = {}
    make, model = str(ex.get(0x010F, "")).strip(), str(ex.get(0x0110, "")).strip()
    if model:
        # "NIKON CORPORATION" + "NIKON D850" → "NIKON D850"、"SONY" + "ILCE-7M5" → "SONY ILCE-7M5"
        brand = make.split()[0] if make else ""
        out["camera"] = model if not brand or model.lower().startswith(brand.lower()) else f"{brand} {model}"
    lens = str(sub.get(0xA434, "")).strip()
    if any(c.isalnum() for c in lens) and "--" not in lens:   # マニュアルレンズ等は "----" "-- mm f/--" になるので除く
        out["lens"] = lens
    f = _num(sub.get(0x829D))
    if f:
        out["f"] = round(f, 1)
    t = _num(sub.get(0x829A))
    if t:
        out["shutter"] = f"1/{round(1 / t)}" if t < 1 else f"{t:g}"
    iso = sub.get(0x8827)
    if isinstance(iso, (list, tuple)):
        iso = iso[0] if iso else None
    if iso:
        out["iso"] = int(iso)
    fl = _num(sub.get(0x920A))
    if fl:
        out["focal"] = round(fl)
    taken = str(sub.get(0x9003, "")).strip()
    if taken:
        out["taken"] = taken.replace(":", "-", 2)   # 2026-11-29 10:12:00
    return out
