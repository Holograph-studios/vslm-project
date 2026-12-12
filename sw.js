/* ==========================================================================
   Mog1 AI Service Worker (sw.js)
   - Network-first for app shell (HTML/CSS/JS/manifest/icons)
   - Pass-through (never cache) for Ollama APIs & tunnels so streaming works live
   ========================================================================== */

var CACHE_NAME = 'mog1-pwa-v3';
var SHELL_ASSETS = [
  './index.html',
  './mini.html',
  './mini_theme.css',
  './mog1_browser_models.js',
  './mini_widget.js',
  './agent_engine.js',
  './sprites.js',
  './knowledge_base.txt',
  './manifest.json',
  './mog1_icon_192.png',
  './mog1_icon_512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(SHELL_ASSETS).catch(function () {});
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) { return caches.delete(k); })
      );
    })
  );
  self.clients.claim();
});

function shouldBypass(urlStr) {
  return (
    urlStr.indexOf('/api/') !== -1 ||
    urlStr.indexOf('/ollama/') !== -1 ||
    urlStr.indexOf('localhost:11434') !== -1 ||
    urlStr.indexOf('127.0.0.1:11434') !== -1 ||
    urlStr.indexOf('trycloudflare.com') !== -1 ||
    urlStr.indexOf('tunnel_config.json') !== -1
  );
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET' || shouldBypass(req.url)) {
    return;
  }

  if (req.url.indexOf(self.location.origin) !== 0) {
    return;
  }

  event.respondWith(
    fetch(req)
      .then(function (networkResp) {
        if (networkResp && networkResp.status === 200) {
          var copy = networkResp.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(req, copy);
          });
        }
        return networkResp;
      })
      .catch(function () {
        return caches.match(req);
      })
  );
});
