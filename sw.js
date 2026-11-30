// =====================================================================
// 서비스 워커 — 앱(PWA)으로 설치했을 때 인터넷이 없어도 화면이 열리게 해 줍니다.
// ---------------------------------------------------------------------
// 우리 사이트 파일은 "인터넷 먼저, 안 되면 저장해 둔 것" 방식이라
// 코드를 고치면 다음에 열 때 바로 반영됩니다. (오래된 화면이 남지 않음)
// 파일을 새로 추가하면 아래 APP_FILES 에도 넣어 주세요.
// =====================================================================

const CACHE = "handong-carrot-v1";
const APP_FILES = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/style.css",
  "./js/config.js",
  "./js/catalog.js",
  "./js/store.js",
  "./js/auth.js",
  "./js/coverScan.js",
  "./js/pwa.js",
  "./js/app.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-180.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(APP_FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  // 이름이 다른 옛날 캐시 지우기
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // 다른 사이트(Firebase, OCR 등)와 GET 이외 요청은 건드리지 않음
  if (e.request.method !== "GET" || url.origin !== location.origin) return;

  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
