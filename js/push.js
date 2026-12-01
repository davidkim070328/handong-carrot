// =====================================================================
// 휴대폰 알림
// ---------------------------------------------------------------------
// 1) 앱이 열려 있을 때: Firestore 로 새 알림이 오면 바로 휴대폰 알림을 띄웁니다. (무료)
// 2) 앱이 꺼져 있을 때: Firebase Cloud Messaging(FCM) 푸시.
//    - CONFIG.VAPID_KEY 가 있어야 기기를 등록할 수 있고
//    - push-worker/ 의 무료 서버(Cloudflare Worker)가 있어야 실제로 보내집니다. (CONFIG.PUSH_WORKER_URL)
// 아이폰은 "홈 화면에 추가"로 설치한 앱에서만 알림을 받을 수 있어요 (iOS 16.4 이상).
// =====================================================================

const Push = {
  // 이 브라우저에서 알림을 쓸 수 있는지
  supported() {
    return "Notification" in window && "serviceWorker" in navigator && location.protocol.startsWith("http");
  },

  permission() {
    return this.supported() ? Notification.permission : "unsupported";
  },

  // "알림 켜기" 버튼에서 호출 (브라우저 규칙상 버튼을 눌렀을 때만 권한을 물을 수 있음)
  async enable() {
    if (!this.supported()) {
      return Pwa.isIOS() && !Pwa.isInstalled()
        ? "아이폰은 먼저 공유 버튼 → '홈 화면에 추가'로 설치한 뒤, 설치한 앱에서 알림을 켤 수 있어요."
        : "이 브라우저는 알림을 지원하지 않아요.";
    }
    const result = await Notification.requestPermission();
    if (result !== "granted") return "알림이 허용되지 않았어요. 브라우저 설정에서 이 사이트 알림을 허용해 주세요.";
    await this.registerDevice();
    return null;
  },

  // FCM 기기 등록 (앱이 꺼져 있어도 받을 수 있게). 이미 허용된 상태면 앱을 열 때마다 호출
  async registerDevice() {
    if (!Store.isCloud() || this.permission() !== "granted" || !CONFIG.VAPID_KEY) return;
    if (!firebase.messaging || !(await firebase.messaging.isSupported())) return;
    try {
      const token = await firebase.messaging().getToken({
        vapidKey: CONFIG.VAPID_KEY,
        serviceWorkerRegistration: await navigator.serviceWorker.ready,
      });
      if (token) Store.saveFcmToken(token);
      // 앱이 열려 있을 때 FCM 메시지는 무시 (아래 show()가 Firestore 로 이미 띄움)
      firebase.messaging().onMessage(() => {});
    } catch (e) {
      console.warn("푸시 기기 등록 실패:", e.message);
    }
  },

  // 앱이 열려 있을 때 새 알림 → 휴대폰 알림 띄우기
  async show(n) {
    if (this.permission() !== "granted") return;
    const reg = await navigator.serviceWorker.ready;
    reg.showNotification("한동 당근", {
      body: n.text,
      icon: "icons/icon-192.png",
      badge: "icons/icon-192.png",
      tag: n.id, // 서버 푸시와 겹쳐도 하나만 보이게
      data: { link: n.link || "#/alerts" },
    });
  },

  // 알림 화면에 보여줄 "알림 켜기" 카드
  card() {
    if (!Store.isCloud()) {
      return Auth.isFirebase()
        ? `<p class="muted small">휴대폰 알림은 준비 중이에요. 지금은 🔔 목록으로 알려 드려요.</p>`
        : `<p class="muted small">시연 모드에서는 🔔 목록으로만 알려 드려요.</p>`;
    }
    const p = this.permission();
    if (p === "granted") {
      return `<p class="muted small">🔔 휴대폰 알림이 켜져 있어요.${CONFIG.VAPID_KEY && CONFIG.PUSH_WORKER_URL ? "" : " (지금은 앱이 열려 있을 때만 와요)"}</p>`;
    }
    if (p === "denied") {
      return `<p class="notice">알림이 차단돼 있어요. 브라우저(또는 휴대폰) 설정에서 이 사이트 알림을 허용해 주세요.</p>`;
    }
    return `
      <div class="install-card">
        <div><b>🔔 휴대폰 알림 켜기</b><div class="small">새 채팅, 찜한 교재 매물을 바로 알려 드려요.</div></div>
        <button class="btn primary small-btn" id="enable-push">켜기</button>
      </div>
      <p id="push-err" class="error"></p>`;
  },

  bindCard() {
    const btn = document.getElementById("enable-push");
    if (!btn) return;
    btn.addEventListener("click", async () => {
      const err = await this.enable();
      if (err) document.getElementById("push-err").textContent = err;
      else render();
    });
  },
};
