#!/usr/bin/env python3
"""
「今日」に画像を1枚追加する。（ふだんは管理アプリ ../site-admin から追加できる）

使い方（archive-site フォルダで）:
    python3 tools/add_diary.py ~/Desktop/photo.jpg
    python3 tools/add_diary.py ~/Desktop/photo.jpg -t "見出し" -m "ひとこと"
    python3 tools/add_diary.py ~/Desktop/photo.jpg -d 2026-11-30   # 日付を指定（省略時は撮影日）
    python3 tools/add_diary.py ~/Desktop/photo.jpg -c roll         # 表紙での反り方を指定

やること:
  1. 表示・3D用の画像を images/diary/<年>/<日付>.jpg に作る（長辺 2048px）
     （同じ日に2枚目なら <日付>-2 のように番号を付ける）
  2. 一覧用のサムネイルを images/diary/<年>/thumb/ に作る（長辺 600px）
  3. どちらも位置情報などのメタデータを消して保存する
  4. data/diary.js に1行追加（安全な撮影情報だけ exif として書く）

元の写真は読むだけで、動かしたり書き換えたりしない。
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import diary_data  # noqa: E402


def main() -> None:
    ap = argparse.ArgumentParser(description="「今日」に画像を追加する")
    ap.add_argument("image", type=Path, help="追加する画像ファイル")
    ap.add_argument("-d", "--date", help="日付 YYYY-MM-DD（省略時は撮影日、なければ今日）")
    ap.add_argument("-t", "--title", default="", help="見出し")
    ap.add_argument("-m", "--text", default="", help="ひとこと（改行は \\n）")
    ap.add_argument("-c", "--curl", choices=diary_data.CURLS, help="表紙での反り方（省略時は自動）")
    args = ap.parse_args()

    src = args.image.expanduser()
    if not src.is_file():
        sys.exit(f"画像が見つかりません: {src}")
    entries = diary_data.read()
    try:
        entry = diary_data.make_entry(src, args.date, args.title, args.text.replace("\\n", "\n"),
                                      args.curl, diary_data.used_ids(entries))
    except ValueError:
        sys.exit(f"日付は YYYY-MM-DD で指定してください: {args.date}")
    diary_data.write([entry] + entries)
    print(f"追加しました: {entry['image']}")
    print(f"表示URL: diary.html?d={entry['id']}")


if __name__ == "__main__":
    main()
