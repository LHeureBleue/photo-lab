#!/usr/bin/env python3
"""
CSS・JS の読み込みに付けている版番号（?v=...）を、いまの日時に書き換える。

スマホのブラウザは、一度読んだ CSS や JS をしばらく使い回すため、
サイトを更新しても古い見た目のままになることがある。
ファイル名の後ろの ?v= が変わると「別のファイル」として読み直すので、
GitHub に送る（push する）前に毎回これを実行する。

使い方（archive-site フォルダで）:
    python3 tools/bump_version.py
"""
import datetime as dt
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# 版番号を付ける対象：自分のサイトの .css / .js（外部の CDN は対象外）
PATTERN = re.compile(r'((?:href|src)="(?!https?:)[^"]+\.(?:css|js))(?:\?v=[\w-]+)?(")')
# main.js の中で読み込んでいる photo3d.js / intro.js にも付ける
IMPORT = re.compile(r'((?:from |import\()"\./(?:photo3d|intro|jukebox|beat/beat-link)\.js)(?:\?v=[\w-]+)?(")')
# beat/beat-link.js の中で読み込んでいる beat/ の部品にも付ける
BEAT_IMPORT = re.compile(r'(from "\./beat-(?:engine|audio|rings)\.js)(?:\?v=[\w-]+)?(")')


def main() -> None:
    v = dt.datetime.now().strftime("%Y%m%d%H%M")
    changed = []
    for f in sorted(ROOT.glob("*.html")):
        s = f.read_text(encoding="utf-8")
        n = PATTERN.sub(rf"\1?v={v}\2", s)
        if n != s:
            f.write_text(n, encoding="utf-8")
            changed.append(f.name)
    # main.js が読み込む photo3d.js・intro.js・jukebox.js にも同じ版番号を付ける
    main = ROOT / "main.js"
    s = main.read_text(encoding="utf-8")
    n = IMPORT.sub(rf"\1?v={v}\2", s)
    if n != s:
        main.write_text(n, encoding="utf-8")
        changed.append(main.name)
    # 写真のビート（beat/beat-link.js が読み込む部品）
    link = ROOT / "beat" / "beat-link.js"
    if link.exists():
        s = link.read_text(encoding="utf-8")
        n = BEAT_IMPORT.sub(rf"\1?v={v}\2", s)
        if n != s:
            link.write_text(n, encoding="utf-8")
            changed.append("beat/beat-link.js")
    print(f"版番号を {v} にしました: {', '.join(changed) or '変更なし'}")


if __name__ == "__main__":
    main()
