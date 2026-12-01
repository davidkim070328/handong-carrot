// =====================================================================
// 앱(PWA) 설치 지원
// ---------------------------------------------------------------------
// - 서비스 워커 등록 (오프라인에서도 열리게)
// - 안드로이드/PC Chrome: "앱 설치" 버튼으로 바로 설치
// - 아이폰(Safari): 공유 버튼 → "홈 화면에 추가" 안내
// 파일을 더블클릭해서 연 경우(file://)에는 동작하지 않습니다.
// =====================================================================

const Pwa = {
  installEvent: null, // 안드로이드/PC Chrome이 주는 설치 이벤트

  init() {
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      navigator.serviceWorker
        .register("sw.js", { updateViaCache: "none" })
        .then((reg) => this.watchUpdates(reg))
        .catch((e) => console.warn("서비스 워커 등록 실패", e));
    }
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault(); // 브라우저 기본 배너 대신 우리 버튼으로
      this.installEvent = e;
      if (typeof render === "function") render();
    });
    window.addEventListener("appinstalled", () => {
      this.installEvent = null;
      if (typeof render === "function") render();
    });
  },

  // 새 버전 자동 반영
  // - 앱을 다시 볼 때(다른 앱에서 돌아올 때)와 10분마다 새 버전이 있는지 확인
  // - 새 버전(sw.js)이 자리 잡으면 화면을 새로고침. 글을 쓰는 중이면 앱을 잠깐 벗어날 때 새로고침
  watchUpdates(reg) {
    const hadController = !!navigator.serviceWorker.controller; // 처음 설치일 때는 새로고침 안 함
    const check = () => reg.update().catch(() => {});
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") check();
    });
    setInterval(check, 10 * 60 * 1000);

    let pending = false;
    const reloadNow = () => {
      if (pending) return;
      pending = true;
      location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController) return;
      if (typeof isTyping === "function" && isTyping()) {
        document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && reloadNow(), { once: true });
      } else {
        reloadNow();
      }
    });
  },

  // 이미 앱으로 열려 있는지
  isInstalled() {
    return window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  },

  isIOS() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent);
  },

  // 설치 안내 카드 HTML (설치됐거나 설치할 수 없으면 빈 문자열)
  card() {
    if (this.isInstalled() || localStorage.getItem("handongCarrot.hideInstall")) return "";
    if (this.installEvent) {
      return `
        <div class="install-card">
          <div><b>📱 한동 당근을 앱으로 설치하세요</b><div class="small">홈 화면 아이콘으로 바로 열 수 있어요.</div></div>
          <button class="btn primary small-btn" id="install-app">설치</button>
        </div>`;
    }
    if (this.isIOS()) {
      return `
        <div class="install-card">
          <div><b>📱 앱처럼 쓰기</b><div class="small">Safari 아래 공유 버튼(⬆️) → "홈 화면에 추가"를 누르세요.</div></div>
          <button class="x" id="hide-install" title="닫기">✕</button>
        </div>`;
    }
    return "";
  },

  bindCard() {
    document.getElementById("hide-install")?.addEventListener("click", () => {
      localStorage.setItem("handongCarrot.hideInstall", "1");
      render();
    });
    const btn = document.getElementById("install-app");
    if (!btn) return;
    btn.addEventListener("click", async () => {
      this.installEvent.prompt();
      await this.installEvent.userChoice;
      this.installEvent = null;
      render();
    });
  },
};

Pwa.init();
