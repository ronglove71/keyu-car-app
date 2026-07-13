/**
 * Service Worker - 讓「外殼」(HTML/CSS/JS/圖片) 可以離線開啟。
 * 注意：車輛資料本身一定要連網才會是最新的，這裡完全不快取 API 回應。
 *
 * 每次更新這個 PWA 的檔案(換圖、改樣式...)，記得把下面的 CACHE_NAME 版本號往上加一，
 * 使用者手機上的舊快取才會被清掉、換成新版本。
 */
var CACHE_NAME = 'keyu-car-pwa-v1';
var APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './logo.png',
  './bg.jpg',
  './car-icon.png',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(APP_SHELL);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (key) { return key !== CACHE_NAME; })
          .map(function (key) { return caches.delete(key); })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var url = event.request.url;

  // 打 API (script.google.com / googleusercontent.com) 一律直接連網，不做任何快取，
  // 確保車輛狀態永遠是最新的，不會被離線快取蓋掉。
  if (url.indexOf('script.google.com') !== -1 || url.indexOf('googleusercontent.com') !== -1) {
    event.respondWith(fetch(event.request));
    return;
  }

  // 其他(外殼檔案)：快取優先，抓不到快取才連網，連網成功順便更新快取
  event.respondWith(
    caches.match(event.request).then(function (cached) {
      var fetchPromise = fetch(event.request).then(function (networkResponse) {
        if (event.request.method === 'GET' && networkResponse && networkResponse.status === 200) {
          var clone = networkResponse.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(event.request, clone); });
        }
        return networkResponse;
      }).catch(function () { return cached; });
      return cached || fetchPromise;
    })
  );
});
