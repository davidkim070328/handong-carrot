// =====================================================================
// 데이터 저장소
// ---------------------------------------------------------------------
// 두 가지 방식으로 동작합니다.
//   cloud : Firebase Firestore. 모든 기기·사용자가 같은 데이터를 봅니다. (실제 서비스)
//   local : 브라우저 localStorage. 서버 없이 시연할 때. (예시 데이터 포함)
// 로그인이 Firebase 모드면 cloud, 시연 모드면 local 로 자동 선택됩니다.
//
// 화면 코드는 Store.db(메모리에 들고 있는 데이터)를 바로 읽고,
// 바꿀 때는 Store 의 함수를 부릅니다. 함수 안에서 put()/del() 로 저장합니다.
// cloud 모드에서는 Firestore 의 변경을 실시간으로 받아 Store.db 를 갱신하고
// Store.onChange() 를 불러 화면을 다시 그립니다.
// =====================================================================

const DB_KEY = "handongCarrot.db.v1";       // local 모드: 모든 사용자가 공유하는 데이터
const SESSION_KEY = "handongCarrot.session"; // local 모드: 탭마다 따로 (sessionStorage)

const LISTING_STATUS = ["판매중", "예약중", "판매완료"];

function emptyDb() {
  return {
    users: {},          // 공개 프로필: 닉네임, 신뢰 지수, 후기, 찜, 수강 과목
    profiles: {},       // 비공개: 학번, 푸시 알림 토큰 (본인만 읽기)
    listings: [],
    chats: [],
    reports: [],
    wanted: [],         // 구해요 글
    notifications: [],  // 알림
    listPrices: {},     // 교재별 새 책 정가 (판매자가 입력)
  };
}

const Store = {
  db: emptyDb(),
  mode: "local",
  email: null,          // cloud 모드에서 로그인한 메일
  unsubscribers: [],    // cloud 모드 실시간 구독 해제 함수들
  onChange: () => {},   // 다른 기기에서 데이터가 바뀌었을 때 (app.js 에서 지정)
  onNewNotification: () => {}, // 나에게 새 알림이 왔을 때 (app.js 에서 지정)

  isCloud() {
    return this.mode === "cloud";
  },

  // ===================================================================
  // local 모드 (localStorage)
  // ===================================================================
  load() {
    this.mode = "local";
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(DB_KEY));
    } catch (e) {}
    if (saved) {
      this.db = { ...emptyDb(), ...saved };
    } else {
      this.db = emptyDb();
      seedDemoData(this); // 처음 열면 예시 데이터 넣기
      this.saveLocal();
    }
    this.ensureShape();
  },

  // 예전 버전 데이터에 새 항목이 없으면 채워 넣기
  ensureShape() {
    Object.values(this.db.users).forEach((u) => {
      u.wishlist ??= [];
      u.myCourses ??= [];
      u.reviews ??= [];
      u.trustLog ??= [];
      // 예전 버전은 학번을 공개 프로필에 저장했음 → 비공개 프로필로 옮김
      if (u.studentId) {
        this.db.profiles[u.email] = { ...(this.db.profiles[u.email] || {}), studentId: u.studentId };
        delete u.studentId;
      }
    });
  },

  saveLocal() {
    localStorage.setItem(DB_KEY, JSON.stringify(this.db));
  },

  reset() {
    localStorage.removeItem(DB_KEY);
    this.load();
  },

  // ===================================================================
  // cloud 모드 (Firestore)
  // ===================================================================
  // 로그인한 뒤 호출. 첫 데이터를 다 받으면 끝나는 Promise.
  connect(email) {
    this.disconnect();
    this.mode = "cloud";
    this.email = email;
    this.db = emptyDb();
    const fs = firebase.firestore();
    const waits = [];

    // 컬렉션(또는 쿼리)을 실시간으로 받아 Store.db 에 반영
    const watch = (query, apply) => {
      let first = true;
      waits.push(
        new Promise((resolve) => {
          const unsub = query.onSnapshot(
            (snap) => {
              apply(snap, first);
              if (first) {
                first = false;
                resolve();
              } else {
                this.onChange();
              }
            },
            (err) => {
              console.warn("Firestore 읽기 실패:", err.message);
              resolve();
            }
          );
          this.unsubscribers.push(unsub);
        })
      );
    };
    const toList = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));

    watch(fs.collection("users"), (snap) => {
      this.db.users = {};
      snap.docs.forEach((d) => (this.db.users[d.id] = { wishlist: [], myCourses: [], reviews: [], trustLog: [], ...d.data(), email: d.id }));
    });
    watch(fs.collection("profiles").doc(email), (doc) => {
      this.db.profiles = { [email]: doc.exists ? doc.data() : {} };
    });
    watch(fs.collection("listings"), (snap) => {
      this.db.listings = toList(snap).sort((a, b) => b.createdAt - a.createdAt);
    });
    watch(fs.collection("wanted"), (snap) => {
      this.db.wanted = toList(snap).sort((a, b) => b.at - a.at);
    });
    // 채팅은 내가 판매자이거나 구매자인 것만 (보안 규칙도 같음)
    let sellerChats = [];
    let buyerChats = [];
    const mergeChats = () => (this.db.chats = [...sellerChats, ...buyerChats]);
    watch(fs.collection("chats").where("seller", "==", email), (snap) => {
      sellerChats = toList(snap);
      mergeChats();
    });
    watch(fs.collection("chats").where("buyer", "==", email), (snap) => {
      buyerChats = toList(snap);
      mergeChats();
    });
    watch(fs.collection("notifications").where("to", "==", email), (snap, first) => {
      this.db.notifications = toList(snap).sort((a, b) => b.at - a.at);
      if (!first) {
        snap.docChanges()
          .filter((c) => c.type === "added")
          .forEach((c) => this.onNewNotification({ ...c.doc.data(), id: c.doc.id }));
      }
    });
    // 관리자인지는 Firestore 규칙(isAdmin)이 정함: 신고 전체를 읽을 수 있으면 관리자
    // (관리자 메일을 공개 코드에 적지 않아도 됨)
    this.admin = false;
    waits.push(
      fs.collection("reports").limit(1).get()
        .then(() => true)
        .catch(() => CONFIG.ADMIN_EMAILS.includes(email))
        .then((isAdmin) => {
          this.admin = isAdmin;
          watch(
            isAdmin ? fs.collection("reports") : fs.collection("reports").where("reporter", "==", email),
            (snap) => (this.db.reports = toList(snap).sort((a, b) => a.at - b.at))
          );
        })
    );
    watch(fs.collection("meta").doc("listPrices"), (doc) => {
      this.db.listPrices = doc.exists ? doc.data() : {};
    });

    return Promise.all(waits).then(() => Promise.all(waits));
  },

  disconnect() {
    this.unsubscribers.forEach((u) => u());
    this.unsubscribers = [];
    this.email = null;
  },

  // ===================================================================
  // 저장 (두 모드 공통 입구)
  // ===================================================================
  // col: 컬렉션 이름, obj: 저장할 문서(메모리에서 이미 바뀐 상태)
  // patch: cloud 모드에서 문서 일부만 바꿀 때 (예: 채팅 메시지 추가)
  put(col, obj, patch) {
    if (!this.isCloud()) return this.saveLocal();
    const id = col === "users" || col === "profiles" ? obj.email || this.email : obj.id;
    const ref = firebase.firestore().collection(col).doc(id);
    const data = JSON.parse(JSON.stringify(obj)); // undefined 값 제거
    delete data.id;
    return (patch ? ref.update(patch) : ref.set(data)).catch((e) => alert("저장 실패: " + e.message));
  },

  del(col, id) {
    if (!this.isCloud()) return this.saveLocal();
    firebase.firestore().collection(col).doc(id).delete().catch((e) => alert("삭제 실패: " + e.message));
  },

  // 기기마다 겹치지 않는 id
  newId(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  },

  // ===================================================================
  // 로그인 세션
  // ===================================================================
  currentEmail() {
    return this.isCloud() ? this.email : sessionStorage.getItem(SESSION_KEY);
  },
  setSession(email) {
    if (this.isCloud()) return; // cloud 모드는 Firebase 로그인 상태를 그대로 씀
    if (email) sessionStorage.setItem(SESSION_KEY, email);
    else sessionStorage.removeItem(SESSION_KEY);
  },
  me() {
    const email = this.currentEmail();
    return email ? this.db.users[email] : null;
  },
  myProfile() {
    return this.db.profiles[this.currentEmail()] || {};
  },

  // ===================================================================
  // 사용자
  // ===================================================================
  getUser(email) {
    return this.db.users[email];
  },

  createUser({ email, nickname, studentId }) {
    const user = {
      email,
      nickname,
      trust: CONFIG.TRUST.START,
      trustLog: [{ delta: 0, reason: "가입 (기본 신뢰 지수)", at: Date.now() }],
      reviews: [], // 내가 받은 후기
      wishlist: [],
      myCourses: [],
      joinedAt: Date.now(),
    };
    this.db.users[email] = user;
    this.db.profiles[email] = { ...(this.db.profiles[email] || {}), email, studentId };
    this.put("profiles", this.db.profiles[email]);
    this.put("users", user);
    return user;
  },

  updateMe(changes) {
    Object.assign(this.me(), changes);
    this.put("users", this.me());
  },

  // 신뢰 지수 변경 + 기록 남기기
  changeTrust(email, delta, reason) {
    const user = this.db.users[email];
    if (!user) return;
    const t = CONFIG.TRUST;
    user.trust = Math.round(Math.min(t.MAX, Math.max(t.MIN, user.trust + delta)) * 10) / 10;
    user.trustLog.push({ delta, reason, at: Date.now() });
    this.put("users", user);
  },

  // ===================================================================
  // 판매글(매물)
  // ===================================================================
  // 교재: { kind: "book", bookId }, 일반 물품: { kind: "item", title }
  createListing(data) {
    const listing = {
      id: this.newId("L"),
      seller: this.currentEmail(),
      status: "판매중",
      buyer: null,       // 예약중/판매완료 때 정한 구매자
      createdAt: Date.now(),
      ...data,
    };
    this.db.listings.unshift(listing);
    this.put("listings", listing);
    this.notifyInterested(listing);
    return listing;
  },

  // 새 매물이 올라오면 찜한 사람·구해요 글 쓴 사람에게 알림
  notifyInterested(listing) {
    const title = listing.kind === "book" ? CATALOG.books.find((b) => b.id === listing.bookId)?.title : listing.title;
    const link = "#/listing/" + listing.id;
    const price = Number(listing.price).toLocaleString("ko-KR") + "원";
    const notified = new Set([listing.seller]);

    if (listing.kind === "book") {
      Object.values(this.db.users).forEach((u) => {
        if (!notified.has(u.email) && u.wishlist.includes(listing.bookId)) {
          this.notify(u.email, `💛 찜한 "${title}" 매물이 올라왔어요 (${price})`, link);
          notified.add(u.email);
        }
      });
    }
    this.openWanted().forEach((w) => {
      const match = listing.kind === "book"
        ? w.bookId === listing.bookId
        : !w.bookId && sharesWord(title, w.title);
      if (match && !notified.has(w.user)) {
        this.notify(w.user, `🙋 구해요 글에 맞는 "${title}" 매물이 올라왔어요 (${price})`, link);
        notified.add(w.user);
      }
    });
  },

  getListing(id) {
    return this.db.listings.find((l) => l.id === id);
  },

  updateListing(id, changes) {
    const l = this.getListing(id);
    Object.assign(l, changes);
    this.put("listings", l);
    return l;
  },

  deleteListing(id) {
    this.db.listings = this.db.listings.filter((l) => l.id !== id);
    this.del("listings", id);
  },

  listingsForBook(bookId) {
    return this.db.listings.filter((l) => l.kind === "book" && l.bookId === bookId);
  },

  itemListings() {
    return this.db.listings.filter((l) => l.kind === "item");
  },

  myListings() {
    const me = this.currentEmail();
    return this.db.listings.filter((l) => l.seller === me);
  },

  // ===================================================================
  // 채팅
  // ===================================================================
  // 판매글 하나 + 구매 희망자 한 명 = 채팅방 하나
  openChat(listingId) {
    const me = this.currentEmail();
    let chat = this.db.chats.find((c) => c.listingId === listingId && c.buyer === me);
    if (!chat) {
      const listing = this.getListing(listingId);
      chat = {
        id: this.newId("C"),
        listingId,
        seller: listing.seller,
        buyer: me,
        messages: [],
        reviewed: false,
        updatedAt: Date.now(),
      };
      this.db.chats.push(chat);
      this.put("chats", chat);
    }
    return chat;
  },

  getChat(id) {
    return this.db.chats.find((c) => c.id === id);
  },

  myChats() {
    const me = this.currentEmail();
    return this.db.chats
      .filter((c) => c.seller === me || c.buyer === me)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  },

  chatsForListing(listingId) {
    return this.db.chats.filter((c) => c.listingId === listingId);
  },

  // type: "text" | "place" | "offer" | "system"
  sendMessage(chatId, text, type = "text", extra = {}) {
    const chat = this.getChat(chatId);
    const me = this.currentEmail();
    const msg = { from: me, type, text, at: Date.now(), ...extra };
    chat.messages.push(msg);
    chat.updatedAt = msg.at;
    // cloud: 두 사람이 동시에 보내도 메시지가 사라지지 않게 "추가"만 함
    this.put("chats", chat, this.isCloud() && {
      messages: firebase.firestore.FieldValue.arrayUnion(msg),
      updatedAt: msg.at,
    });
    // 상대방에게 알림 (시스템 메시지는 제외)
    if (type !== "system") {
      const other = chat.seller === me ? chat.buyer : chat.seller;
      this.notify(other, `💬 ${this.me()?.nickname ?? ""}: ${text}`, "#/chat/" + chatId);
    }
  },

  // 메시지 내용을 고친 경우(예: 가격 제안 수락 표시) 채팅방 전체 저장
  saveChat(chat) {
    this.put("chats", chat);
  },

  // ===================================================================
  // 찜
  // ===================================================================
  isWished(bookId) {
    return this.me()?.wishlist.includes(bookId);
  },
  toggleWish(bookId) {
    const list = this.me().wishlist;
    const i = list.indexOf(bookId);
    if (i >= 0) list.splice(i, 1);
    else list.push(bookId);
    this.put("users", this.me());
  },
  wishCount(bookId) {
    return Object.values(this.db.users).filter((u) => u.wishlist.includes(bookId)).length;
  },

  // ===================================================================
  // 알림
  // ===================================================================
  // fixedId: 같은 알림이 두 번 생기지 않게 고정 번호를 줄 때 (예: 학기말 알림)
  notify(to, text, link, fixedId) {
    if (!to) return;
    if (fixedId && this.db.notifications.some((x) => x.id === fixedId)) return;
    const n = { id: fixedId || this.newId("N"), to, from: this.currentEmail(), text, link, at: Date.now(), read: false };
    this.db.notifications.unshift(n);
    const saved = this.put("notifications", n);
    // cloud: 저장이 끝나면 푸시 발송 서버(Cloudflare Worker)에 알림 번호를 알려 줌
    if (this.isCloud() && CONFIG.PUSH_WORKER_URL) {
      saved.then(() =>
        fetch(CONFIG.PUSH_WORKER_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: n.id }),
        }).catch((e) => console.warn("푸시 요청 실패:", e.message))
      );
    }
  },
  myNotifications() {
    return this.db.notifications.filter((n) => n.to === this.currentEmail());
  },
  unreadCount() {
    return this.myNotifications().filter((n) => !n.read).length;
  },
  markAllRead() {
    this.myNotifications()
      .filter((n) => !n.read)
      .forEach((n) => {
        n.read = true;
        this.put("notifications", n, this.isCloud() && { read: true });
      });
  },

  // 푸시 알림 받을 기기 등록 (Firebase Cloud Messaging 토큰)
  saveFcmToken(token) {
    const p = this.myProfile();
    p.fcmTokens ??= [];
    if (p.fcmTokens.includes(token)) return;
    p.fcmTokens.push(token);
    p.email = this.currentEmail();
    this.db.profiles[p.email] = p;
    this.put("profiles", p);
  },

  // ===================================================================
  // 구해요
  // ===================================================================
  // 교재: { bookId }, 일반 물품: { title }
  createWanted(data) {
    const w = { id: this.newId("W"), user: this.currentEmail(), done: false, at: Date.now(), ...data };
    this.db.wanted.unshift(w);
    this.put("wanted", w);
    return w;
  },
  openWanted() {
    return this.db.wanted.filter((w) => !w.done);
  },
  wantedForBook(bookId) {
    return this.openWanted().filter((w) => w.bookId === bookId);
  },
  updateWanted(id, changes) {
    const w = this.db.wanted.find((x) => x.id === id);
    Object.assign(w, changes);
    this.put("wanted", w);
  },
  deleteWanted(id) {
    this.db.wanted = this.db.wanted.filter((w) => w.id !== id);
    this.del("wanted", id);
  },

  // ===================================================================
  // 내 수강 과목
  // ===================================================================
  addMyCourse(course, prof) {
    const list = this.me().myCourses;
    if (!list.some((c) => c.course === course && c.prof === prof)) list.push({ course, prof });
    this.put("users", this.me());
  },
  removeMyCourse(index) {
    this.me().myCourses.splice(index, 1);
    this.put("users", this.me());
  },

  // ===================================================================
  // 적정가
  // ===================================================================
  setListPrice(bookId, price) {
    this.db.listPrices[bookId] = price;
    if (!this.isCloud()) return this.saveLocal();
    firebase.firestore().collection("meta").doc("listPrices").set({ [bookId]: price }, { merge: true });
  },

  // ===================================================================
  // 후기
  // ===================================================================
  leaveReview(chatId, good, comment) {
    const chat = this.getChat(chatId);
    const target = chat.seller;
    this.db.users[target].reviews.push({
      from: this.currentEmail(),
      good,
      comment,
      listingId: chat.listingId,
      at: Date.now(),
    });
    chat.reviewed = true;
    this.put("chats", chat, this.isCloud() && { reviewed: true });
    const t = CONFIG.TRUST;
    this.changeTrust(target, good ? t.GOOD_REVIEW : t.BAD_REVIEW, good ? "거래 후기: 좋았어요" : "거래 후기: 별로예요");
  },

  // ===================================================================
  // 신고
  // ===================================================================
  createReport({ target, chatId, reason }) {
    const r = {
      id: this.newId("R"),
      reporter: this.currentEmail(),
      target,
      chatId,
      reason,
      status: "접수", // 접수 → 사기 확인 / 허위 신고 / 기각
      at: Date.now(),
    };
    this.db.reports.push(r);
    this.put("reports", r);
  },

  resolveReport(id, result) {
    const r = this.db.reports.find((x) => x.id === id);
    r.status = result;
    this.put("reports", r);
    const t = CONFIG.TRUST;
    if (result === "사기 확인") this.changeTrust(r.target, t.FRAUD_CONFIRMED, "사기 신고가 사실로 확인됨");
    if (result === "허위 신고") this.changeTrust(r.reporter, t.FALSE_REPORT, "허위 신고로 판정됨");
  },

  // 신고 처리 화면을 볼 수 있는지 (local 시연 모드는 누구나)
  canModerate() {
    return !this.isCloud() || !!this.admin;
  },
};

// =====================================================================
// 예시 데이터 (가상) — local 시연 모드에서만. 화면이 비어 보이지 않도록
// 실제 사용자가 아닌 시연용 계정입니다. 내 정보 > "데이터 초기화"로 다시 만들 수 있습니다.
// =====================================================================
function seedDemoData(store) {
  const demoUsers = [
    { email: "demo.seller1@handong.ac.kr", nickname: "[예시] 새내기탈출", trust: 41.2 },
    { email: "demo.seller2@handong.ac.kr", nickname: "[예시] 전전3학년", trust: 38.0 },
    { email: "demo.seller3@handong.ac.kr", nickname: "[예시] 졸업준비중", trust: 36.5 },
  ];
  demoUsers.forEach((u) => {
    store.db.users[u.email] = {
      ...u,
      trustLog: [{ delta: 0, reason: "예시 계정", at: Date.now() }],
      reviews: [],
      wishlist: [],
      myCourses: [],
      joinedAt: Date.now(),
      demo: true,
    };
  });

  const book = (title) => CATALOG.books.find((b) => b.title.startsWith(title)).id;
  const demoListings = [
    { kind: "book", bookId: book("Engineering Design"), price: 8000, condition: "필기 약간", status: "판매중", seller: demoUsers[0].email, description: "형광펜 표시 조금 있어요." },
    { kind: "book", bookId: book("Engineering Design"), price: 10000, condition: "거의 새것", status: "예약중", seller: demoUsers[1].email, description: "한 학기 사용, 깨끗합니다." },
    { kind: "book", bookId: book("Engineering Design"), price: 7000, condition: "필기 많음", status: "판매완료", seller: demoUsers[2].email, description: "" },
    { kind: "book", bookId: book("문제부터 풀자 C"), price: 12000, condition: "새 책 수준", status: "판매중", seller: demoUsers[1].email, description: "거의 안 폈어요." },
    { kind: "book", bookId: book("Signals and Systems"), price: 25000, condition: "필기 약간", status: "판매중", seller: demoUsers[2].email, description: "연습문제 풀이 메모 있음" },
    { kind: "book", bookId: book("Computer Networking"), price: 20000, condition: "거의 새것", status: "판매중", seller: demoUsers[0].email, description: "" },
    { kind: "item", title: "공학용 계산기 (fx-570ES)", price: 9000, condition: "거의 새것", status: "판매중", seller: demoUsers[0].email, description: "건전지 새로 갈았어요." },
    { kind: "item", title: "기숙사 책상 스탠드", price: 5000, condition: "사용감 있음", status: "판매중", seller: demoUsers[2].email, description: "밝기 3단계 조절" },
  ];
  store.db.wanted = [
    { id: store.newId("W"), user: demoUsers[1].email, bookId: book("Discrete Mathematics and Its Applications, 8/e"), maxPrice: 20000, note: "필기 있어도 괜찮아요", done: false, at: Date.now() - 7200000, demo: true },
    { id: store.newId("W"), user: demoUsers[2].email, title: "전공 서적 꽂을 책꽂이", maxPrice: 10000, note: "", done: false, at: Date.now() - 10800000, demo: true },
  ];
  demoListings.forEach((l, i) => {
    store.db.listings.push({ id: store.newId("L"), buyer: null, createdAt: Date.now() - i * 3600000, demo: true, ...l });
  });
}

// 일반 물품 구해요 글과 매물 제목이 두 글자 이상 단어를 하나라도 공유하면 "맞는 매물"로 봄
function sharesWord(a, b) {
  const ws = (s) => s.toLowerCase().split(/[^0-9a-z가-힣]+/).filter((w) => w.length >= 2);
  const set = new Set(ws(a));
  return ws(b).some((w) => set.has(w));
}
