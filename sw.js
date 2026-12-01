// =====================================================================
// 서비스 워커 — 앱(PWA)으로 설치했을 때 인터넷이 없어도 화면이 열리게 해 줍니다.
// ---------------------------------------------------------------------
// 우리 사이트 파일은 "인터넷 먼저, 안 되면 저장해 둔 것" 방식이라
// 코드를 고치면 다음에 열 때 바로 반영됩니다. (오래된 화면이 남지 않음)
// 파일을 새로 추가하면 아래 APP_FILES 에도 넣어 주세요.
// ★ 코드를 고쳐 배포할 때마다 아래 CACHE 숫자를 하나 올려 주세요.
//   그래야 이미 앱을 열어 둔 휴대폰도 새 버전을 알아채고 자동으로 새로고침해요.
// =====================================================================

const CACHE = "handong-carrot-v6";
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
  "./js/push.js",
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
    fetch(e.request, { cache: "no-cache" }) // 새로 배포한 파일을 바로 받도록 (브라우저 캐시 확인)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});

// =====================================================================
// 푸시 알림 (앱이 꺼져 있을 때) — Firebase Cloud Messaging
// 발송 서버(push-worker)가 보낸 메시지를 받아 휴대폰 알림으로 띄웁니다.
// =====================================================================
try {
  importScripts("js/config.js");
  if (CONFIG.AUTH_MODE === "firebase" && CONFIG.VAPID_KEY) {
    importScripts(
      "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js",
      "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js"
    );
    firebase.initializeApp(CONFIG.firebase);
    firebase.messaging().onBackgroundMessage((payload) => {
      const d = payload.data || {};
      return self.registration.showNotification(d.title || "한동 당근", {
        body: d.body || "",
        icon: "icons/icon-192.png",
        badge: "icons/icon-192.png",
        tag: d.id, // 같은 알림이 두 번 뜨지 않게
        data: { link: d.link || "#/alerts" },
      });
    });
  }
} catch (e) {
  // 인터넷이 없으면 푸시 기능만 빠지고 나머지는 그대로 동작
}

// 알림을 누르면 앱을 열고 해당 화면으로 이동
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const link = (e.notification.data && e.notification.data.link) || "#/alerts";
  const url = new URL("./" + (link.startsWith("#") ? "index.html" + link : link), self.registration.scope).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.startsWith(self.registration.scope));
      if (open) {
        open.navigate(url);
        return open.focus();
      }
      return self.clients.openWindow(url);
    })
  );
});
