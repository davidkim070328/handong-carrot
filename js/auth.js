// =====================================================================
// 한동대 메일 인증
// ---------------------------------------------------------------------
// CONFIG.AUTH_MODE 에 따라 두 가지 방식 중 하나로 동작합니다.
//   local    : 시연용. 6자리 코드를 화면에 보여주고 입력하면 인증 완료.
//   firebase : 한동대 메일 + 비밀번호로 가입하고, 메일로 온 인증 링크를 한 번 누르면 끝.
//              인증 링크가 다른 브라우저 창에서 열려도, 앱으로 돌아오면 자동으로 이어집니다.
//              (설치한 앱 안에서 로그인이 끝나도록 이메일 링크 로그인 대신 이 방식을 씀)
// =====================================================================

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

  // ===================================================================
  // local(시연) 모드: 화면에 보여주는 6자리 코드
  // ===================================================================
  requestLocalCode(email) {
    email = email.trim().toLowerCase();
    if (!this.isHandongEmail(email)) return { ok: false, error: `한동대 메일(${CONFIG.EMAIL_DOMAIN})만 가입할 수 있어요.` };
    this.localEmail = email;
    this.localCode = String(Math.floor(100000 + Math.random() * 900000));
    return { ok: true, demoCode: this.localCode };
  },

  checkLocalCode(code) {
    if (code.trim() !== this.localCode) return null;
    return this.localEmail;
  },

  // ===================================================================
  // firebase 모드: 메일 + 비밀번호
  // 모두 실패하면 한국어 오류 문장을 던집니다 (throw)
  // ===================================================================
  async signUp(email, password) {
    email = email.trim().toLowerCase();
    if (!this.isHandongEmail(email)) throw new Error(`한동대 메일(${CONFIG.EMAIL_DOMAIN})만 가입할 수 있어요.`);
    try {
      const { user } = await firebase.auth().createUserWithEmailAndPassword(email, password);
      await user.sendEmailVerification();
    } catch (e) {
      throw new Error(authMessage(e));
    }
  },

  async signIn(email, password) {
    try {
      await firebase.auth().signInWithEmailAndPassword(email.trim().toLowerCase(), password);
    } catch (e) {
      throw new Error(authMessage(e));
    }
  },

  async resendVerification() {
    try {
      await firebase.auth().currentUser.sendEmailVerification();
    } catch (e) {
      throw new Error(authMessage(e));
    }
  },

  // 메일 인증을 마쳤는지 서버에 다시 물어봄
  async checkVerified() {
    const user = firebase.auth().currentUser;
    if (!user) return false;
    await user.reload();
    if (!user.emailVerified) return false;
    await user.getIdToken(true); // 인증됨 정보가 담긴 새 토큰 (데이터베이스 권한에 필요)
    return true;
  },

  async resetPassword(email) {
    email = email.trim().toLowerCase();
    if (!email) throw new Error("비밀번호를 찾을 메일 주소를 먼저 입력해 주세요.");
    try {
      await firebase.auth().sendPasswordResetEmail(email);
    } catch (e) {
      throw new Error(authMessage(e));
    }
  },

  async logout() {
    if (this.isFirebase()) await firebase.auth().signOut();
    Store.setSession(null);
  },
};

// Firebase 오류 코드 → 한국어 안내
function authMessage(e) {
  const messages = {
    "auth/email-already-in-use": "이미 가입한 메일이에요. '로그인'으로 들어와 주세요.",
    "auth/invalid-email": "메일 주소 형식이 올바르지 않아요.",
    "auth/weak-password": "비밀번호는 6자 이상으로 정해 주세요.",
    "auth/invalid-credential": "메일 또는 비밀번호가 맞지 않아요.",
    "auth/wrong-password": "메일 또는 비밀번호가 맞지 않아요.",
    "auth/user-not-found": "가입하지 않은 메일이에요. '처음이에요'로 가입해 주세요.",
    "auth/too-many-requests": "시도가 너무 많았어요. 잠시 후 다시 해 주세요.",
    "auth/operation-not-allowed": "Firebase 콘솔에서 '이메일/비밀번호' 로그인이 꺼져 있어요.",
    "auth/network-request-failed": "인터넷 연결을 확인해 주세요.",
  };
  return messages[e.code] || e.message;
}

// Firebase 모드일 때만 Firebase 스크립트를 불러옵니다.
// (로그인 + Firestore 데이터베이스 + 푸시 알림)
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
    .then(() => Promise.all([
      load("firebase-auth-compat.js"),
      load("firebase-firestore-compat.js"),
      load("firebase-messaging-compat.js").catch(() => {}), // 푸시는 없어도 앱은 동작
    ]))
    .then(() => {
      firebase.initializeApp(CONFIG.firebase);
      // 개발용: 내 컴퓨터의 Firebase 에뮬레이터로 시험할 때만 (window.HC_EMULATOR = true)
      if (window.HC_EMULATOR) {
        firebase.auth().useEmulator("http://localhost:9099");
        firebase.firestore().useEmulator("localhost", 8080);
      }
    });
}
