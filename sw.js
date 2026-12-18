/*
 * 電波がなくても開けるようにする係（Service Worker）
 * - 画面とプログラム … 先に新しいものを取りにいき、だめなら手元の控えを使う
 * - 文字の形（フォント）… 一度読んだら、手元のものを使い続ける
 * レシピや写真はここでは扱わない（store.js の IndexedDB に入っている）
 */
const CACHE = 'uchi-no-recipe-v10';
const CORE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'fonts/fonts.css',
  'js/base.js',
  'js/store.js',
  'js/parse.js',
  'js/kinds.js',
  'js/recipes.js',
  'js/card.js',
  'js/print.js',
  'js/designer.js',
  'js/photo.js',
  'js/quick.js',
  'js/edit.js',
  'js/peek.js',
  'js/read.js',
  'js/ai.js',
  'js/words.js',
  'js/ocr.js',
  'js/gather.js',
  'js/backup.js',
  'js/main.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/apple-touch-icon.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(CORE))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) =>
        Promise.all(ks.filter((k) => k.startsWith('uchi-no-recipe-v') && k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});
const isFont = (url) => /\.woff2$/.test(url.pathname) || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // 読み取りの道具（大きい）は ocr.js が自分でしまう。ここでは二重にしまわない
  if (/\/ocr\/.*\.(onnx|json)$/.test(url.pathname)) return;
  if (e.request.method !== 'GET' || (url.origin !== location.origin && !isFont(url))) return;
  e.respondWith(
    (async () => {
      const tool = /\/ocr\//.test(url.pathname);
      const cache = await caches.open(tool ? 'uchi-no-ocr-1' : CACHE);
      const had = await cache.match(e.request, { ignoreSearch: url.origin === location.origin });
      if ((isFont(url) || tool) && had) return had;
      try {
        const res = await Promise.race([fetch(e.request), new Promise((_, no) => had && setTimeout(no, 4000))]);
        if (res.ok) cache.put(e.request, res.clone());
        return res;
      } catch (err) {
        if (had) return had;
        if (e.request.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
        throw err;
      }
    })(),
  );
});
