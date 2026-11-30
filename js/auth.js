// =====================================================================
// 한동대 메일 인증
// ---------------------------------------------------------------------
// CONFIG.AUTH_MODE 에 따라 두 가지 방식 중 하나로 동작합니다.
//   local    : 시연용. 6자리 코드를 화면에 보여주고 입력하면 인증 완료.
//   firebase : Firebase "이메일 링크 로그인"으로 실제 메일을 보냅니다.
// 두 방식 모두 인증이 끝나면 Auth.onVerified(email) 로 이어집니다.
// =====================================================================

const PENDING_EMAIL_KEY = "handongCarrot.pendingEmail";

const Auth = {
  localCode: null,  // local 모드에서 만든 인증 코드
  localEmail: null,

  isHandongEmail(email) {
    return email.toLowerCase().endsWith(CONFIG.EMAIL_DOMAIN);
  },

  // 파일을 더블클릭해서 연 경우(file://)엔 Firebase가 동작하지 않으므로 시연 모드로 대체
  // 인터넷이 없어 Firebase를 못 불러온 경우에도 시연 모드로 대체
  firebaseFailed: false,

  isFirebase() {
    return CONFIG.AUTH_MODE === "firebase" && location.protocol !== "file:" && !this.firebaseFailed;
  },

  // 설정은 firebase 인데 시연 모드로 대체된 상태인지
  isFallback() {
    return CONFIG.AUTH_MODE === "firebase" && !this.isFirebase();
  },

  // ----- 1단계: 인증 요청 -----
  // 성공 시 { ok: true, demoCode? } 반환
  async requestVerification(email) {
    email = email.trim().toLowerCase();
    if (!this.isHandongEmail(email)) {
      return { ok: false, error: `한동대 메일(${CONFIG.EMAIL_DOMAIN})만 가입할 수 있어요.` };
    }

    if (this.isFirebase()) {
      try {
        await firebase.auth().sendSignInLinkToEmail(email, {
          url: location.href.split("#")[0],
          handleCodeInApp: true,
        });
        localStorage.setItem(PENDING_EMAIL_KEY, email);
        return { ok: true };
      } catch (e) {
        const reasons = {
          "auth/operation-not-allowed": "Firebase 콘솔에서 '이메일 링크(비밀번호 없는 로그인)'가 꺼져 있어요.",
          "auth/unauthorized-continue-uri": "지금 주소가 Firebase 승인된 도메인에 없어요. (Authentication > 설정 > 승인된 도메인)",
          "auth/invalid-email": "메일 주소 형식이 올바르지 않아요.",
          "auth/quota-exceeded": "오늘 보낼 수 있는 로그인 메일 수를 넘었어요. 잠시 후 다시 시도해 주세요.",
        };
        return { ok: false, error: "메일 전송 실패: " + (reasons[e.code] || e.message) };
      }
    }

    // local 모드: 실제 메일 대신 코드를 만들어 화면에 보여줌
    this.localEmail = email;
    this.localCode = String(Math.floor(100000 + Math.random() * 900000));
    return { ok: true, demoCode: this.localCode };
  },

  // ----- 2단계(local): 코드 확인 -----
  checkLocalCode(code) {
    if (code.trim() !== this.localCode) return null;
    return this.localEmail;
  },

  // ----- 2단계(firebase): 메일 링크를 눌러 돌아왔을 때 -----
  async completeFirebaseLinkIfAny() {
    if (!this.isFirebase()) return null;
    const auth = firebase.auth();
    if (!auth.isSignInWithEmailLink(location.href)) return null;
    let email = localStorage.getItem(PENDING_EMAIL_KEY);
    if (!email) email = prompt("인증한 한동대 메일 주소를 다시 입력해 주세요.");
    const result = await auth.signInWithEmailLink(email, location.href);
    localStorage.removeItem(PENDING_EMAIL_KEY);
    history.replaceState(null, "", location.pathname); // 주소창의 인증 파라미터 지우기
    return result.user.email.toLowerCase();
  },

  async logout() {
    if (this.isFirebase()) await firebase.auth().signOut();
    Store.setSession(null);
  },
};

// Firebase 모드일 때만 Firebase 스크립트를 불러옵니다.
function loadFirebaseIfNeeded() {
  if (!Auth.isFirebase()) return Promise.resolve();
  const base = "https://www.gstatic.com/firebasejs/10.12.2/";
  const load = (src) =>
    new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = base + src;
      s.onload = resolve;
      s.onerror = () => reject(new Error(src + " 로드 실패"));
      document.head.appendChild(s);
    });
  return load("firebase-app-compat.js")
    .then(() => load("firebase-auth-compat.js"))
    .then(() => firebase.initializeApp(CONFIG.firebase));
}
