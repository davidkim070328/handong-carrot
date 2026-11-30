// =====================================================================
// 데이터 저장소 (브라우저 localStorage 사용)
// ---------------------------------------------------------------------
// 시제품이라 서버 없이 브라우저에 저장합니다. 같은 브라우저 안에서는
// 탭을 여러 개 열어 다른 계정으로 로그인하면 채팅을 주고받을 수 있습니다.
// 나중에 Firebase Firestore 등으로 바꿀 때는 이 파일의 함수 내용만 바꾸면 됩니다.
// =====================================================================

const DB_KEY = "handongCarrot.db.v1";       // 모든 사용자가 공유하는 데이터
const SESSION_KEY = "handongCarrot.session"; // 탭마다 따로 (sessionStorage)

const LISTING_STATUS = ["판매중", "예약중", "판매완료"];

const Store = {
  db: null,

  // ---------- 기본 ----------
  load() {
    try {
      this.db = JSON.parse(localStorage.getItem(DB_KEY));
    } catch (e) {
      this.db = null;
    }
    if (!this.db) {
      this.db = { users: {}, listings: [], chats: [], reports: [], nextId: 1 };
      seedDemoData(this); // 처음 열면 예시 데이터 넣기
      this.save();
    }
    this.ensureShape();
  },

  // 예전 버전 데이터에 새 항목이 없으면 채워 넣기
  ensureShape() {
    const d = this.db;
    d.wanted ??= [];        // 구해요 글
    d.notifications ??= []; // 알림
    d.listPrices ??= {};    // 교재별 새 책 정가 (판매자가 입력)
    Object.values(d.users).forEach((u) => {
      u.wishlist ??= [];    // 찜한 교재 id
      u.myCourses ??= [];   // 내 수강 과목 [{ course, prof }]
    });
  },

  save() {
    localStorage.setItem(DB_KEY, JSON.stringify(this.db));
  },

  reset() {
    localStorage.removeItem(DB_KEY);
    this.load();
  },

  newId(prefix) {
    const id = prefix + this.db.nextId++;
    return id;
  },

  // ---------- 로그인 세션 (탭별) ----------
  currentEmail() {
    return sessionStorage.getItem(SESSION_KEY);
  },
  setSession(email) {
    if (email) sessionStorage.setItem(SESSION_KEY, email);
    else sessionStorage.removeItem(SESSION_KEY);
  },
  me() {
    const email = this.currentEmail();
    return email ? this.db.users[email] : null;
  },

  // ---------- 사용자 ----------
  getUser(email) {
    return this.db.users[email];
  },

  createUser({ email, nickname, studentId }) {
    const user = {
      email,
      nickname,
      studentId,
      trust: CONFIG.TRUST.START,
      trustLog: [{ delta: 0, reason: "가입 (기본 신뢰 지수)", at: Date.now() }],
      reviews: [], // 내가 받은 후기
      wishlist: [],
      myCourses: [],
      joinedAt: Date.now(),
    };
    this.db.users[email] = user;
    this.save();
    return user;
  },

  // 신뢰 지수 변경 + 기록 남기기
  changeTrust(email, delta, reason) {
    const user = this.db.users[email];
    if (!user) return;
    const t = CONFIG.TRUST;
    user.trust = Math.round(Math.min(t.MAX, Math.max(t.MIN, user.trust + delta)) * 10) / 10;
    user.trustLog.push({ delta, reason, at: Date.now() });
    this.save();
  },

  // ---------- 판매글(매물) ----------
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
    this.save();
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
    this.save();
    return l;
  },

  deleteListing(id) {
    this.db.listings = this.db.listings.filter((l) => l.id !== id);
    this.save();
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

  // ---------- 채팅 ----------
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
      this.save();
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
    chat.messages.push({ from: this.currentEmail(), type, text, at: Date.now(), ...extra });
    chat.updatedAt = Date.now();
    this.save();
  },

  // ---------- 찜 ----------
  isWished(bookId) {
    return this.me()?.wishlist.includes(bookId);
  },
  toggleWish(bookId) {
    const list = this.me().wishlist;
    const i = list.indexOf(bookId);
    if (i >= 0) list.splice(i, 1);
    else list.push(bookId);
    this.save();
  },
  wishCount(bookId) {
    return Object.values(this.db.users).filter((u) => u.wishlist.includes(bookId)).length;
  },

  // ---------- 알림 ----------
  notify(to, text, link) {
    this.db.notifications.unshift({ id: this.newId("N"), to, text, link, at: Date.now(), read: false });
    this.save();
  },
  myNotifications() {
    return this.db.notifications.filter((n) => n.to === this.currentEmail());
  },
  unreadCount() {
    return this.myNotifications().filter((n) => !n.read).length;
  },
  markAllRead() {
    this.myNotifications().forEach((n) => (n.read = true));
    this.save();
  },

  // ---------- 구해요 ----------
  // 교재: { bookId }, 일반 물품: { title }
  createWanted(data) {
    const w = { id: this.newId("W"), user: this.currentEmail(), done: false, at: Date.now(), ...data };
    this.db.wanted.unshift(w);
    this.save();
    return w;
  },
  openWanted() {
    return this.db.wanted.filter((w) => !w.done);
  },
  wantedForBook(bookId) {
    return this.openWanted().filter((w) => w.bookId === bookId);
  },
  updateWanted(id, changes) {
    Object.assign(this.db.wanted.find((w) => w.id === id), changes);
    this.save();
  },
  deleteWanted(id) {
    this.db.wanted = this.db.wanted.filter((w) => w.id !== id);
    this.save();
  },

  // ---------- 내 수강 과목 ----------
  addMyCourse(course, prof) {
    const list = this.me().myCourses;
    if (!list.some((c) => c.course === course && c.prof === prof)) list.push({ course, prof });
    this.save();
  },
  removeMyCourse(index) {
    this.me().myCourses.splice(index, 1);
    this.save();
  },

  // ---------- 적정가 ----------
  setListPrice(bookId, price) {
    this.db.listPrices[bookId] = price;
    this.save();
  },

  // ---------- 후기 ----------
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
    const t = CONFIG.TRUST;
    this.changeTrust(target, good ? t.GOOD_REVIEW : t.BAD_REVIEW, good ? "거래 후기: 좋았어요" : "거래 후기: 별로예요");
  },

  // ---------- 신고 ----------
  createReport({ target, chatId, reason }) {
    this.db.reports.push({
      id: this.newId("R"),
      reporter: this.currentEmail(),
      target,
      chatId,
      reason,
      status: "접수", // 접수 → 사기 확인 / 허위 신고 / 기각
      at: Date.now(),
    });
    this.save();
  },

  resolveReport(id, result) {
    const r = this.db.reports.find((x) => x.id === id);
    r.status = result;
    const t = CONFIG.TRUST;
    if (result === "사기 확인") this.changeTrust(r.target, t.FRAUD_CONFIRMED, "사기 신고가 사실로 확인됨");
    if (result === "허위 신고") this.changeTrust(r.reporter, t.FALSE_REPORT, "허위 신고로 판정됨");
    this.save();
  },
};

// =====================================================================
// 예시 데이터 (가상) — 처음 실행할 때 화면이 비어 보이지 않도록
// 실제 사용자가 아닌 시연용 계정입니다. 내 정보 > "데이터 초기화"로 다시 만들 수 있습니다.
// =====================================================================
function seedDemoData(store) {
  const demoUsers = [
    { email: "demo.seller1@handong.ac.kr", nickname: "[예시] 새내기탈출", studentId: "22000001", trust: 41.2 },
    { email: "demo.seller2@handong.ac.kr", nickname: "[예시] 전전3학년", studentId: "23000002", trust: 38.0 },
    { email: "demo.seller3@handong.ac.kr", nickname: "[예시] 졸업준비중", studentId: "21000003", trust: 36.5 },
  ];
  demoUsers.forEach((u) => {
    store.db.users[u.email] = {
      ...u,
      trustLog: [{ delta: 0, reason: "예시 계정", at: Date.now() }],
      reviews: [],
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
