/*
 * サイトのページ設定
 * ------------------------------------------------------------
 * public: true  … ナビに表示され、だれでも見られる
 * public: false … ナビに出さず、直接URLで開いても「準備中」と表示する
 *                 （自分で確認したいときは URL の末尾に ?preview を付ける
 *                   例: shop.html?preview ）
 *
 * 準備ができたら false を true に変えるだけで公開されます。
 * 並び順がそのままナビの順番になります。
 */
window.SITE = {
  name: "宇田写真研究室",
  nameEn: "UDA PHOTOGRAPHIC LABORATORY",
  pages: [
    { slug: "diary",      href: "diary.html",      title: "今日",       public: true  },
    { slug: "diary-all",  href: "diary-all.html",  title: "今日の一覧", public: true  },
    { slug: "clientwork", href: "clientwork.html", title: "仕事",       public: false },
    { slug: "books",      href: "books.html",      title: "Books",      public: false },
    { slug: "shop",       href: "shop.html",       title: "Shop",       public: false },
    { slug: "profile",    href: "profile.html",    title: "Profile",    public: true  },
    { slug: "about",      href: "about.html",      title: "About",      public: true  },
    { slug: "contact",    href: "contact.html",    title: "Contact",    public: true  },
  ],

  /*
   * Contact ページに並べる SNS のアイコン
   * ------------------------------------------------------------
   * url に自分のページのアドレスを入れると、アイコンがリンクになります。
   * url が空のアイコンは表示されません（contact.html?preview で開くと薄く表示されます）。
   * 使えるアイコン: instagram / x
   */
  social: [
    { icon: "instagram", label: "Instagram", url: "" },   // 例: "https://www.instagram.com/アカウント名/"
    { icon: "x",         label: "X",         url: "" },   // 例: "https://x.com/アカウント名"
  ],
};
