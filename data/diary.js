/*
 * 「今日」の記事データ
 * ------------------------------------------------------------
 * 1行 = 1件。新しいものが上。
 * ふだんは tools/add_diary.py で追加すれば、この行は自動で書き足されます。
 *
 *   id    : URL に使う名前（diary.html?d=この値）。画像ファイル名と同じ
 *   date  : 日付 YYYY-MM-DD
 *   image : 画像のパス
 *   title : 見出し（空でもよい）
 *   text  : ひとこと（空でもよい。改行は \n）
 *   curl  : 表紙での反り方（省略可。省略すると自動で選ばれる）
 *           bow / bow-short / corner / roll / wave / twist / flat
 *   w, h  : 画像の幅・高さ(px)。追加スクリプトが自動で書く
 *   src   : 元にした写真のファイル名。追加スクリプトが自動で書く
 *   thumb : 一覧用の小さい画像（長辺600px）。追加スクリプトが自動で作る
 *   exif  : 撮影情報（カメラ・レンズ・F値など。位置情報は含めない）。追加スクリプトが自動で書く
 *
 * 項目の詳しい説明は data/README.md
 */
window.DIARY = [
// ↓ この行の下に新しい記事が追加されます（この行は消さないでください）
{"id": "2026-11-29-24", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-24.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-24.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08418.jpg"},
{"id": "2026-11-29", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29.jpg", "thumb": "images/diary/2026/thumb/2026-11-29.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08431.jpg"},
{"id": "2026-11-29-23", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-23.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-23.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08432.jpg"},
{"id": "2026-11-29-22", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-22.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-22.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08434.jpg"},
{"id": "2026-11-29-21", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-21.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-21.jpg", "title": "", "text": "", "w": 1333, "h": 2000, "src": "A7V08435.jpg"},
{"id": "2026-11-29-20", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-20.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-20.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08436.jpg"},
{"id": "2026-11-29-19", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-19.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-19.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08442.jpg"},
{"id": "2026-11-29-18", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-18.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-18.jpg", "title": "", "text": "", "w": 1333, "h": 2000, "src": "A7V08446.jpg"},
{"id": "2026-11-29-25", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-25.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-25.jpg", "title": "", "text": "", "w": 1333, "h": 2000, "src": "A7V08449.jpg"},
{"id": "2026-11-29-17", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-17.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-17.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08451.jpg"},
{"id": "2026-11-29-16", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-16.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-16.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08452.jpg"},
{"id": "2026-11-29-15", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-15.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-15.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08453.jpg"},
{"id": "2026-11-29-14", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-14.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-14.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08454.jpg"},
{"id": "2026-11-29-26", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-26.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-26.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08455.jpg"},
{"id": "2026-11-29-13", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-13.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-13.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08456.jpg"},
{"id": "2026-11-29-27", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-27.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-27.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08457.jpg"},
{"id": "2026-11-29-12", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-12.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-12.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08465.jpg"},
{"id": "2026-11-29-11", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-11.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-11.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08475.jpg"},
{"id": "2026-11-29-28", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-28.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-28.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08477.jpg"},
{"id": "2026-11-29-10", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-10.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-10.jpg", "title": "", "text": "", "w": 1333, "h": 2000, "src": "A7V08479.jpg"},
{"id": "2026-11-29-9", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-9.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-9.jpg", "title": "", "text": "", "w": 1333, "h": 2000, "src": "A7V08480.jpg"},
{"id": "2026-11-29-29", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-29.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-29.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08481.jpg"},
{"id": "2026-11-29-8", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-8.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-8.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08483.jpg"},
{"id": "2026-11-29-7", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-7.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-7.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08484.jpg"},
{"id": "2026-11-29-6", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-6.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-6.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08488.jpg"},
{"id": "2026-11-29-5", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-5.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-5.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08493.jpg"},
{"id": "2026-11-29-4", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-4.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-4.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08501.jpg"},
{"id": "2026-11-29-3", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-3.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-3.jpg", "title": "", "text": "", "w": 2000, "h": 1333, "src": "A7V08502.jpg"},
{"id": "2026-11-29-30", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-30.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-30.jpg", "title": "", "text": "", "w": 1280, "h": 720, "src": "C0578T01.jpg"},
{"id": "2026-11-29-2", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-2.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-2.jpg", "title": "", "text": "", "w": 1280, "h": 720, "src": "C0579T01.jpg"},
{"id": "2026-11-29-31", "date": "2026-11-29", "image": "images/diary/2026/2026-11-29-31.jpg", "thumb": "images/diary/2026/thumb/2026-11-29-31.jpg", "title": "", "text": "", "w": 1280, "h": 720, "src": "C0589T01.jpg"},
{"id": "2026-11-22-33", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-33.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-33.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0703.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 4.0, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 13:45:20"}},
{"id": "2026-11-22-31", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-31.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-31.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0701.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 4.0, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 13:45:08"}},
{"id": "2026-11-22-29", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-29.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-29.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0699.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 4.0, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 13:44:55"}},
{"id": "2026-11-22-26", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-26.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-26.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0694.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 4.0, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 12:44:07"}},
{"id": "2026-11-22-25", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-25.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-25.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0693.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 4.0, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 12:37:17"}},
{"id": "2026-11-22-24", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-24.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-24.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0692.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 2.8, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 12:35:14"}},
{"id": "2026-11-22-21", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-21.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-21.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0689.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 2.8, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 12:33:02"}},
{"id": "2026-11-22-20", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-20.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-20.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0688.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 2.8, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 12:32:56"}},
{"id": "2026-11-22-19", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-19.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-19.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0687.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 2.0, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 12:32:40"}},
{"id": "2026-11-22-18", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-18.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-18.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0686.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 2.0, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 12:32:22"}},
{"id": "2026-11-22-16", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-16.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-16.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0684.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 5.6, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 12:31:49"}},
{"id": "2026-11-22-15", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-15.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-15.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0683.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 5.6, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 12:31:47"}},
{"id": "2026-11-22-14", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-14.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-14.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0682.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 4.0, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 12:27:00"}},
{"id": "2026-11-22-13", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-13.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-13.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0681.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 4.0, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 12:26:19"}},
{"id": "2026-11-22-9", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-9.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-9.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0677.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 2.0, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 11:33:29"}},
{"id": "2026-11-22-7", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-7.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-7.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0675.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 2.8, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 11:31:21"}},
{"id": "2026-11-22-5", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-5.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-5.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0673.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 2.8, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 11:29:21"}},
{"id": "2026-11-22-4", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-4.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-4.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0672.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 2.8, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 11:29:20"}},
{"id": "2026-11-22-3", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-3.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-3.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0671.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 2.8, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 11:29:17"}},
{"id": "2026-11-22-2", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22-2.jpg", "thumb": "images/diary/2026/thumb/2026-11-22-2.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0670.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 2.8, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 11:29:15"}},
{"id": "2026-11-22", "date": "2026-11-22", "image": "images/diary/2026/2026-11-22.jpg", "thumb": "images/diary/2026/thumb/2026-11-22.jpg", "title": "", "text": "", "w": 2048, "h": 2048, "src": "850_0669.jpg", "exif": {"camera": "NIKON CORPORATION NIKON D850", "f": 2.8, "shutter": "1/1000", "iso": 100, "focal": 55, "taken": "2026-11-22 11:28:23"}},
];
