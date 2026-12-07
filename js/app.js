// =====================================================================
// 한동 당근 — 화면(View)과 화면 이동(Router)
// ---------------------------------------------------------------------
// 주소의 # 뒤 부분으로 화면을 고릅니다.
//   #/                 홈 (과목 검색 / 일반 물품)
//   #/course/코드       과목 → 교수 선택 → 필요 교재와 매물
//   #/listing/ID       판매글 상세
//   #/sell             판매글 등록
//   #/chats, #/chat/ID 채팅 목록 / 채팅방
//   #/me               내 정보 (신뢰 지수, 내 판매글)
//   #/admin            신고 처리 (시연용 관리자 화면)
// =====================================================================

const $view = () => document.getElementById("view");

// ---------------------------------------------------------------------
// 작은 도우미 함수들
// ---------------------------------------------------------------------
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
const won = (n) => Number(n).toLocaleString("ko-KR") + "원";

function timeAgo(t) {
  const m = Math.floor((Date.now() - t) / 60000);
  if (m < 1) return "방금";
  if (m < 60) return m + "분 전";
  if (m < 1440) return Math.floor(m / 60) + "시간 전";
  return Math.floor(m / 1440) + "일 전";
}

const findCourse = (code) => CATALOG.courses.find((c) => c.code === code);
const findBook = (id) => CATALOG.books.find((b) => b.id === id);
const booksForCourse = (code, prof) =>
  CATALOG.books.filter((b) => b.uses.some((u) => u.course === code && (!prof || u.professor === prof)));
const nick = (email) => Store.getUser(email)?.nickname ?? "알 수 없음";

function listingTitle(l) {
  return l.kind === "book" ? findBook(l.bookId)?.title ?? "(삭제된 교재)" : l.title;
}

// 판매중만 재고로 셈 (예약중·판매완료는 재고 아님)
const onSale = (list) => list.filter((l) => l.status === "판매중");

function statusBadge(status) {
  const cls = { 판매중: "b-sale", 예약중: "b-reserved", 판매완료: "b-sold" }[status];
  return `<span class="badge ${cls}">${status}</span>`;
}

function trustText(email) {
  const u = Store.getUser(email);
  return u ? `신뢰 ${u.trust.toFixed(1)}` : "";
}

function thumb(l, size = "") {
  if (l.photo) return `<img class="thumb ${size}" src="${l.photo}" alt="">`;
  return `<div class="thumb ${size} thumb-empty">${l.kind === "book" ? "📘" : "📦"}</div>`;
}

// 판매글 한 줄 (목록용)
function listingRow(l, { showTitle = false } = {}) {
  return `
    <a class="listing-row ${l.status === "판매완료" ? "is-sold" : ""}" href="#/listing/${l.id}">
      ${thumb(l)}
      <div class="listing-info">
        ${showTitle ? `<div class="listing-title">${esc(listingTitle(l))}</div>` : ""}
        <div><b>${won(l.price)}</b> ${statusBadge(l.status)}</div>
        <div class="muted small">
          상태: ${esc(l.condition)} · ${esc(trustText(l.seller))}
          ${l.status === "판매완료" ? " · 문의 불가 (재고 0)" : ""}
        </div>
      </div>
    </a>`;
}

// 판매중 → 예약중 → 판매완료 순, 같은 상태는 싼 순
function sortListings(list) {
  const order = { 판매중: 0, 예약중: 1, 판매완료: 2 };
  return [...list].sort((a, b) => order[a.status] - order[b.status] || a.price - b.price);
}

function on(selector, event, fn) {
  document.querySelectorAll(selector).forEach((el) => el.addEventListener(event, fn));
}

function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

// 사진을 작게 줄여서 문자열(dataURL)로 — localStorage 용량 절약
function resizeImage(file, max = 480) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.7));
    };
    img.src = URL.createObjectURL(file);
  });
}

// ---------------------------------------------------------------------
// 라우터
// ---------------------------------------------------------------------
function parseHash() {
  const [path, query] = location.hash.replace(/^#/, "").split("?");
  const parts = path.split("/").filter(Boolean);
  return { parts, params: new URLSearchParams(query || "") };
}

function render() {
  if (Store.connecting) {
    $view().innerHTML = `<p class="empty">불러오는 중…</p>`;
    return;
  }
  const me = Store.me();
  maybeSendSeasonNotice();
  renderHeader(me);
  if (!me) return LoginView.render();

  const { parts, params } = parseHash();
  const page = parts[0] || "";
  window.scrollTo(0, 0);

  if (page === "") HomeView(params);
  else if (page === "courses") CoursesView();
  else if (page === "course") CourseView(decodeURIComponent(parts[1]), params);
  else if (page === "book") BookView(parts[1]);
  else if (page === "wanted") WantedNewView(params);
  else if (page === "bulk-sell") BulkSellView();
  else if (page === "alerts") AlertsView();
  else if (page === "listing") ListingView(parts[1]);
  else if (page === "sell") SellView(params);
  else if (page === "chats") ChatListView();
  else if (page === "chat") ChatView(parts[1]);
  else if (page === "me") MeView();
  else if (page === "admin") AdminView();
  else $view().innerHTML = `<p class="empty">페이지를 찾을 수 없어요. <a href="#/">홈으로</a></p>`;

  // 아래 메뉴에서 현재 위치 표시
  document.querySelectorAll(".bottom-nav a").forEach((a) => {
    const target = a.getAttribute("href").replace("#/", "");
    a.classList.toggle("active", target === page || (target === "chats" && page === "chat"));
  });
}

function renderHeader(me) {
  document.getElementById("my-trust").textContent = me ? `신뢰 ${me.trust.toFixed(1)}` : "";
  const bell = document.getElementById("bell");
  bell.hidden = !me;
  const unread = me ? Store.unreadCount() : 0;
  bell.querySelector(".count").textContent = unread || "";
  document.querySelector(".bottom-nav").hidden = !me;
}

// ---------------------------------------------------------------------
// 로그인 / 가입
// ---------------------------------------------------------------------
const LoginView = {
  // 시연 모드: email → code → profile
  // 실제 모드: email(로그인/가입) → verify(메일 인증 기다리기) → profile
  step: "email",
  signup: false, // 실제 모드에서 "처음이에요(가입)" 화면인지
  verifiedEmail: null,
  demoCode: null,
  error: "",
  info: "",

  render() {
    const v = $view();
    const demoNote = Auth.isFirebase()
      ? ""
      : Auth.isFallback()
        ? `<p class="notice">${location.protocol === "file:" ? "파일을 직접 열어서" : "Firebase에 연결할 수 없어서"} 시연 모드로 동작 중이에요. 실제 메일 인증은 인터넷이 되는 곳에서 로컬 서버(README 참고)나 배포 주소로 열면 돼요.</p>`
        : `<p class="notice">시연 모드: 실제 메일 대신 인증 코드를 화면에 보여줘요. (설정: js/config.js 의 AUTH_MODE)</p>`;
    const err = this.error ? `<p class="error">${esc(this.error)}</p>` : "";
    const info = this.info ? `<p class="notice">${esc(this.info)}</p>` : "";

    if (this.step === "email" && Auth.isFirebase()) {
      // ---------- 실제 모드: 메일 + 비밀번호 ----------
      const su = this.signup;
      v.innerHTML = `
        <section class="card login">
          <div class="tabs">
            <a href="javascript:void 0" id="tab-in" class="${su ? "" : "active"}">로그인</a>
            <a href="javascript:void 0" id="tab-up" class="${su ? "active" : ""}">처음이에요 (가입)</a>
          </div>
          <p class="muted">한동대 메일(${CONFIG.EMAIL_DOMAIN})로 인증한 학생만 이용할 수 있어요.</p>
          <form id="f">
            <label>학교 메일<input name="email" type="email" autocomplete="username" placeholder="아이디${CONFIG.EMAIL_DOMAIN}" required></label>
            <label>비밀번호${su ? " (6자 이상)" : ""}<input name="pw" type="password" autocomplete="${su ? "new-password" : "current-password"}" minlength="6" required></label>
            ${err}${info}
            <button class="btn primary wide">${su ? "가입하고 인증 메일 받기" : "로그인"}</button>
          </form>
          ${su ? "" : `<button class="link small" id="forgot">비밀번호를 잊었어요</button>`}
        </section>`;
      on("#tab-in", "click", () => this.set({ signup: false, error: "", info: "" }));
      on("#tab-up", "click", () => this.set({ signup: true, error: "", info: "" }));
      on("#f", "submit", async (e) => {
        e.preventDefault();
        const btn = e.target.querySelector("button");
        btn.disabled = true;
        try {
          if (su) await Auth.signUp(e.target.email.value, e.target.pw.value);
          else await Auth.signIn(e.target.email.value, e.target.pw.value);
          // 다음 단계는 로그인 상태 변화(onFirebaseUser)가 이어서 처리
        } catch (ex) {
          this.set({ error: ex.message, info: "" });
        }
      });
      on("#forgot", "click", async () => {
        try {
          await Auth.resetPassword(document.querySelector("#f [name=email]").value);
          this.set({ info: "비밀번호를 다시 정하는 메일을 보냈어요. 메일의 링크에서 새 비밀번호를 정한 뒤 여기서 로그인하세요.", error: "" });
        } catch (ex) {
          this.set({ error: ex.message, info: "" });
        }
      });
    } else if (this.step === "verify") {
      // ---------- 실제 모드: 메일 인증 기다리기 ----------
      const email = firebase.auth().currentUser?.email ?? "";
      v.innerHTML = `
        <section class="card login">
          <h2>메일함을 확인하세요</h2>
          <p><b>${esc(email)}</b> 로 인증 메일을 보냈어요.</p>
          <ol class="small">
            <li>메일의 인증 링크를 누르세요. (다른 창에서 열려도 괜찮아요)</li>
            <li>이 화면(앱)으로 돌아오면 자동으로 다음 단계로 넘어가요.</li>
          </ol>
          <p class="muted small">메일이 안 보이면 스팸함도 확인해 주세요.</p>
          ${err}${info}
          <button class="btn primary wide" id="check">인증했어요</button>
          <div class="row">
            <button class="btn small-btn" id="resend">메일 다시 보내기</button>
            <button class="btn small-btn" id="other">다른 메일로</button>
          </div>
        </section>`;
      on("#check", "click", () => checkVerifiedAndContinue(true));
      on("#resend", "click", async () => {
        try {
          await Auth.resendVerification();
          this.set({ info: "인증 메일을 다시 보냈어요.", error: "" });
        } catch (ex) {
          this.set({ error: ex.message, info: "" });
        }
      });
      on("#other", "click", () => Auth.logout());
      startVerifyPolling();
    } else if (this.step === "email") {
      // ---------- 시연 모드: 화면에 코드 ----------
      v.innerHTML = `
        <section class="card login">
          <h2>한동대 재학생 인증</h2>
          <p class="muted">한동대 메일(${CONFIG.EMAIL_DOMAIN})로 인증한 학생만 이용할 수 있어요.</p>
          <form id="f">
            <label>학교 메일<input name="email" type="email" placeholder="학번 또는 아이디${CONFIG.EMAIL_DOMAIN}" required></label>
            ${err}
            <button class="btn primary">인증 메일 받기</button>
          </form>
          ${demoNote}
        </section>`;
      on("#f", "submit", (e) => {
        e.preventDefault();
        const res = Auth.requestLocalCode(e.target.email.value);
        if (!res.ok) return this.set({ error: res.error });
        this.set({ step: "code", demoCode: res.demoCode, error: "" });
      });
    } else if (this.step === "code") {
      v.innerHTML = `
        <section class="card login">
          <h2>인증 코드 입력</h2>
          <p class="muted">${esc(Auth.localEmail)} 로 보낸 6자리 코드를 입력하세요.</p>
          <p class="notice">시연 모드 인증 코드: <b class="code">${this.demoCode}</b></p>
          <form id="f">
            <input name="code" inputmode="numeric" maxlength="6" placeholder="000000" required>
            ${err}
            <button class="btn primary">확인</button>
            <button type="button" class="btn" id="back">메일 다시 입력</button>
          </form>
        </section>`;
      on("#f", "submit", (e) => {
        e.preventDefault();
        const email = Auth.checkLocalCode(e.target.code.value);
        if (!email) return this.set({ error: "코드가 맞지 않아요." });
        onVerified(email);
      });
      on("#back", "click", () => this.set({ step: "email", error: "" }));
    } else if (this.step === "profile") {
      v.innerHTML = `
        <section class="card login">
          <h2>처음 오셨네요!</h2>
          <p class="muted">${esc(this.verifiedEmail)} 인증 완료. 거래에 쓸 정보를 입력해 주세요.</p>
          <form id="f">
            <label>학번 (8자리)<input name="sid" inputmode="numeric" maxlength="8" placeholder="22000000" required></label>
            <label>닉네임<input name="nick" maxlength="12" placeholder="예: 공설입문러" required></label>
            ${err}
            <button class="btn primary">시작하기</button>
          </form>
        </section>`;
      on("#f", "submit", (e) => {
        e.preventDefault();
        const sid = e.target.sid.value.trim();
        const nickname = e.target.nick.value.trim();
        if (!/^\d{8}$/.test(sid)) return this.set({ error: "학번은 숫자 8자리로 입력해 주세요." });
        if (!nickname) return this.set({ error: "닉네임을 입력해 주세요." });
        Store.createUser({ email: this.verifiedEmail, nickname, studentId: sid });
        Store.setSession(this.verifiedEmail); // 시연 모드만 (실제 모드는 Firebase 로그인 상태 사용)
        Object.assign(this, { step: "email", error: "" }); // 다음 로그인 때를 위해 초기화
        go("#/");
      });
    }
  },

  set(changes) {
    Object.assign(this, changes);
    this.render();
  },
};

// 인증 완료 → 이미 가입한 사람은 바로 로그인, 처음이면 프로필 입력
function onVerified(email) {
  if (Store.getUser(email)) {
    Store.setSession(email);
    LoginView.step = "email";
    go(location.hash || "#/"); // 알림을 눌러 들어온 경우 그 화면 그대로
  } else {
    LoginView.set({ step: "profile", verifiedEmail: email, error: "" });
  }
}

// ---------------------------------------------------------------------
// 홈: 통합 검색 + 최신 매물 피드 / 구해요
// ---------------------------------------------------------------------
function HomeView(params) {
  const me = Store.me();
  const tab = params.get("tab") === "wanted" ? "wanted" : "feed";
  const filter = { kind: "all", showSold: false }; // 피드 필터 (화면 안에서만 유지)

  $view().innerHTML = `
    <div class="search">
      <input id="q" type="search" placeholder="책 이름, 저자, 과목, 교수님, 물품" autocomplete="off">
      <span>🔍</span>
    </div>
    ${Pwa.card()}
    ${sellSeasonBanner()}
    <div class="shortcuts">
      <span class="muted small">내 수강 과목</span>
      <div class="chips">
        ${me.myCourses.map((c) => `
          <a class="chip" href="#/course/${encodeURIComponent(c.course)}?prof=${encodeURIComponent(c.prof)}">${esc(findCourse(c.course)?.name)} · ${esc(c.prof)}</a>`).join("")}
        ${me.myCourses.length ? "" : `<a class="chip ghost" href="#/me">+ 수강 과목 등록</a>`}
        <a class="chip ghost" href="#/courses">과목·교수로 찾기 →</a>
      </div>
    </div>
    <div class="tabs">
      <a href="#/" class="${tab === "feed" ? "active" : ""}">최신 매물</a>
      <a href="#/?tab=wanted" class="${tab === "wanted" ? "active" : ""}">구해요 ${Store.openWanted().length}</a>
    </div>
    ${tab === "feed" ? `
      <div class="chips" id="filters">
        <button class="chip active" data-kind="all">전체</button>
        <button class="chip" data-kind="book">교재</button>
        <button class="chip" data-kind="item">일반 물품</button>
        <label class="toggle small"><input type="checkbox" id="show-sold"> 판매완료 포함</label>
      </div>` : ""}
    <div id="results"></div>
    ${tab === "feed"
      ? `<a class="btn primary wide" href="#/sell">+ 판매글 등록</a>`
      : `<a class="btn primary wide" href="#/wanted/new">+ 구해요 글 쓰기</a>`}`;

  const draw = () => {
    const q = document.getElementById("q").value.trim().toLowerCase();
    document.getElementById("results").innerHTML =
      tab === "feed" ? feedResults(q, filter) : wantedList(q);
    bindWishButtons(draw);
  };

  Pwa.bindCard();
  on("#q", "input", draw);
  on("#filters [data-kind]", "click", (e) => {
    filter.kind = e.currentTarget.dataset.kind;
    document.querySelectorAll("#filters [data-kind]").forEach((b) => b.classList.toggle("active", b === e.currentTarget));
    draw();
  });
  on("#show-sold", "change", (e) => {
    filter.showSold = e.target.checked;
    draw();
  });
  draw();
}

// 교재 검색용 글자: 제목·저자·사용 과목·교수
function bookSearchText(book) {
  return [book.title, book.author, ...book.uses.flatMap((u) => [findCourse(u.course)?.name, u.course, u.professor])]
    .join(" ")
    .toLowerCase();
}

function listingSearchText(l) {
  if (l.kind === "item") return l.title.toLowerCase();
  const book = findBook(l.bookId);
  return book ? bookSearchText(book) : "";
}

function feedResults(q, filter) {
  let html = "";

  // 검색어가 있으면 수업계획서 교재 중 맞는 책을 먼저 보여줌 (매물이 없어도 찜·구해요 가능)
  if (q && filter.kind !== "item") {
    const books = CATALOG.books.filter((b) => bookSearchText(b).includes(q)).slice(0, 6);
    if (books.length) {
      html += `<h3 class="section-title">교재</h3>` + books.map(bookResult).join("");
    }
  }

  const listings = Store.db.listings
    .filter((l) => filter.kind === "all" || l.kind === filter.kind)
    .filter((l) => filter.showSold || l.status !== "판매완료")
    .filter((l) => !q || listingSearchText(l).includes(q))
    .sort((a, b) => b.createdAt - a.createdAt); // 최신순

  html += q ? `<h3 class="section-title">매물</h3>` : "";
  html += listings.map((l) => listingRow(l, { showTitle: true })).join("") ||
    `<p class="empty">${q ? "맞는 매물이 없어요. 위 교재를 찜하거나 구해요 글을 올려 보세요." : "아직 매물이 없어요."}</p>`;
  return html;
}

// 교재 한 줄 (검색 결과용): 재고, 찜, 구해요
function bookResult(book) {
  const sale = onSale(Store.listingsForBook(book.id));
  const minPrice = sale.length ? Math.min(...sale.map((l) => l.price)) : null;
  const courses = [...new Set(book.uses.map((u) => findCourse(u.course)?.name))].join(", ");
  return `
    <div class="book-result">
      <a href="#/book/${book.id}" class="book-result-info">
        <div class="listing-title">📘 ${esc(book.title)}</div>
        <div class="muted small">${esc(courses)}</div>
        <div class="small ${sale.length ? "accent" : "muted"}">${sale.length ? `매물 ${sale.length} · 최저 ${won(minPrice)}` : "재고 0"}</div>
      </a>
      ${wishButton(book.id)}
    </div>`;
}

function wishButton(bookId) {
  const wished = Store.isWished(bookId);
  return `<button class="wish ${wished ? "on" : ""}" data-wish="${bookId}" title="찜하면 매물이 올라올 때 알려 드려요">
    ${wished ? "♥" : "♡"} 찜 ${Store.wishCount(bookId) || ""}</button>`;
}

// 찜 버튼 누르면 찜/해제하고 redraw 로 화면 다시 그리기
function bindWishButtons(redraw = render) {
  on("[data-wish]", "click", (e) => {
    e.preventDefault();
    Store.toggleWish(e.currentTarget.dataset.wish);
    redraw();
  });
}

// ---------------------------------------------------------------------
// 구해요
// ---------------------------------------------------------------------
function wantedTitle(w) {
  return w.bookId ? findBook(w.bookId)?.title : w.title;
}

function wantedList(q) {
  const list = Store.openWanted().filter((w) => {
    if (!q) return true;
    const book = w.bookId && findBook(w.bookId);
    return (book ? bookSearchText(book) : w.title.toLowerCase()).includes(q);
  });
  if (!list.length) return `<p class="empty">구해요 글이 없어요.</p>`;
  return `<p class="muted small">이 책·물품을 찾는 사람이 있어요. 가지고 있다면 판매글을 올려 주세요. 올리면 구하는 사람에게 바로 알림이 가요.</p>` +
    list.map(wantedRow).join("");
}

function wantedRow(w) {
  const mine = w.user === Store.currentEmail();
  const sellUrl = w.bookId ? `#/sell?book=${w.bookId}` : `#/sell?kind=item&title=${encodeURIComponent(w.title)}`;
  return `
    <div class="card wanted">
      <div class="listing-title">🙋 ${esc(wantedTitle(w))}</div>
      <div class="small">${w.maxPrice ? `희망 가격 ${won(w.maxPrice)} 이하` : "가격 협의"} · ${w.bookId ? "교재" : "일반 물품"}</div>
      ${w.note ? `<div class="muted small">${esc(w.note)}</div>` : ""}
      <div class="muted tiny">${esc(nick(w.user))} · ${esc(trustText(w.user))} · ${timeAgo(w.at)}</div>
      ${mine ? `<span class="tag">내 글</span>` : `<a class="btn small-btn" href="${sellUrl}">제가 팔게요 →</a>`}
    </div>`;
}

// ---------------------------------------------------------------------
// 교재 검색 고르기 (구해요·판매 등록에서 사용)
// 책 이름·저자·과목·교수 아무거나 입력하면 맞는 교재만 보여 줌
// ---------------------------------------------------------------------
function bookPickerHtml(selectedId) {
  const book = selectedId && findBook(selectedId);
  return `
    <div class="book-picker">
      <div class="search">
        <input class="bp-q" type="search" placeholder="책 이름, 저자, 과목, 교수님으로 검색" autocomplete="off">
        <span>🔍</span>
      </div>
      <div class="bp-chosen">${book ? bookPickerChosen(book) : ""}</div>
      <div class="bp-results"></div>
    </div>`;
}

function bookPickerUses(book) {
  return [...new Set(book.uses.map((u) => `${findCourse(u.course)?.name || u.course} · ${u.professor}`))].slice(0, 2).join(" / ");
}

function bookPickerChosen(book) {
  return `<div class="bp-item is-chosen">✅ <b>${esc(book.title)}</b><div class="muted small">${esc(bookPickerUses(book))}</div></div>`;
}

// root: .book-picker 를 담은 요소, onPick(book): 교재를 골랐을 때
function bindBookPicker(root, onPick) {
  const q = root.querySelector(".bp-q");
  const results = root.querySelector(".bp-results");
  const draw = () => {
    const text = q.value.trim().toLowerCase();
    if (!text) return (results.innerHTML = "");
    const words = text.split(/\s+/);
    const found = CATALOG.books.filter((b) => {
      const t = bookSearchText(b);
      return words.every((w) => t.includes(w));
    });
    results.innerHTML = found.length
      ? found.slice(0, 8).map((b) => `
          <button type="button" class="bp-item" data-id="${b.id}">
            <b>📘 ${esc(b.title)}</b>
            <div class="muted small">${esc([b.author, bookPickerUses(b)].filter(Boolean).join(" · "))}</div>
          </button>`).join("") + (found.length > 8 ? `<p class="muted small">${found.length - 8}권 더 있어요. 조금 더 자세히 입력해 보세요.</p>` : "")
      : `<p class="muted small">맞는 교재가 없어요. 다른 글자로 찾아보세요.</p>`;
  };
  q.addEventListener("input", draw);
  results.addEventListener("click", (e) => {
    const btn = e.target.closest(".bp-item");
    if (!btn) return;
    const book = findBook(btn.dataset.id);
    root.querySelector(".bp-chosen").innerHTML = bookPickerChosen(book);
    q.value = "";
    results.innerHTML = "";
    onPick(book);
  });
}

function WantedNewView(params) {
  const preBook = params.get("book");
  const kind = params.get("kind") === "item" ? "item" : "book";

  $view().innerHTML = `
    <a class="back" href="javascript:history.back()">← 뒤로</a>
    <h2>구해요 글 쓰기</h2>
    <p class="muted small">찾는 책이 올라오면 알림으로 알려 드려요. 판매자들도 이 글을 보고 판매글을 올릴 수 있어요.</p>
    <div class="tabs">
      <a href="#/wanted/new" class="${kind === "book" ? "active" : ""}">교재</a>
      <a href="#/wanted/new?kind=item" class="${kind === "item" ? "active" : ""}">일반 물품</a>
    </div>
    <form id="f" class="card">
      ${kind === "book"
        ? `<label>찾는 교재</label>
           ${bookPickerHtml(preBook)}
           <input type="hidden" name="book" value="${preBook && findBook(preBook) ? preBook : ""}">`
        : `<label>물품 이름<input name="title" maxlength="40" placeholder="예: 책꽂이" required></label>`}
      <label>희망 가격 (원, 선택)<input name="maxPrice" type="number" min="0" step="500" placeholder="이 가격 이하면 좋아요"></label>
      <label>하고 싶은 말 (선택)<input name="note" maxlength="100" placeholder="예: 필기 있어도 괜찮아요"></label>
      <p id="err" class="error"></p>
      <button class="btn primary wide">올리기</button>
    </form>`;

  if (kind === "book") bindBookPicker(document.querySelector("#f .book-picker"), (book) => {
    document.querySelector("#f [name=book]").value = book.id;
    document.getElementById("err").textContent = "";
  });

  on("#f", "submit", (e) => {
    e.preventDefault();
    const f = e.target;
    const data = { maxPrice: Number(f.maxPrice.value) || null, note: f.note.value.trim() };
    if (kind === "book") {
      data.bookId = f.book.value;
      if (!data.bookId) return (document.getElementById("err").textContent = "찾는 교재를 검색해서 골라 주세요.");
      if (!Store.isWished(data.bookId)) Store.toggleWish(data.bookId); // 구하는 책은 자동으로 찜
    } else {
      data.title = f.title.value.trim();
      if (!data.title) return (document.getElementById("err").textContent = "물품 이름을 입력해 주세요.");
    }
    Store.createWanted(data);
    go("#/?tab=wanted");
  });
}

// ---------------------------------------------------------------------
// 과목·교수로 찾기 (보조 화면)
// ---------------------------------------------------------------------
function CoursesView() {
  $view().innerHTML = `
    <a class="back" href="#/">← 홈</a>
    <h2>과목·교수로 찾기</h2>
    <div class="search">
      <input id="q" type="search" placeholder="과목명, 과목코드, 교수님" autocomplete="off">
      <span>🔍</span>
    </div>
    <div id="results"></div>`;
  const draw = () => {
    document.getElementById("results").innerHTML = courseList(document.getElementById("q").value.trim().toLowerCase());
  };
  on("#q", "input", draw);
  draw();
}

function courseList(q) {
  const courses = CATALOG.courses
    .filter((c) => !q || [c.name, c.code, ...c.professors].some((s) => s.toLowerCase().includes(q)))
    .map((c) => {
      const books = booksForCourse(c.code);
      const stock = onSale(books.flatMap((b) => Store.listingsForBook(b.id))).length;
      return { c, books, stock };
    })
    // 거래 가능한 교재가 있는 과목 → 매물 많은 순
    .sort((a, b) => (b.books.length > 0) - (a.books.length > 0) || b.stock - a.stock);

  if (!courses.length) return `<p class="empty">검색 결과가 없어요.</p>`;
  return `<p class="muted small">${CATALOG.semester} 수업계획서 기준</p>` +
    courses.map(({ c, books, stock }) => `
      <a class="course-row ${books.length ? "" : "is-dim"}" href="#/course/${encodeURIComponent(c.code)}">
        <div>
          <div class="course-name">${esc(c.name)}</div>
          <div class="muted small">${c.code} · ${esc(c.professors.join(", "))}</div>
        </div>
        <div class="course-meta">
          ${books.length ? `교재 ${books.length}권<br><b class="${stock ? "accent" : "muted"}">매물 ${stock}</b>` : `<span class="muted small">구매 교재 없음</span>`}
        </div>
      </a>`).join("");
}

// ---------------------------------------------------------------------
// 교재 한 권 화면 (검색 결과에서 들어옴)
// ---------------------------------------------------------------------
function BookView(id) {
  const book = findBook(id);
  if (!book) return ($view().innerHTML = `<p class="empty">교재를 찾을 수 없어요.</p>`);
  $view().innerHTML = `<a class="back" href="javascript:history.back()">← 뒤로</a>` + bookCard(book);
  bindWishButtons();
}

// ---------------------------------------------------------------------
// 학기말 "팔 책 정리"
// ---------------------------------------------------------------------
// 오늘이 CONFIG.SELL_SEASONS 기간 안이면 그 기간 번호, 아니면 -1
function sellSeasonIndex(date = new Date()) {
  const md = String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
  return CONFIG.SELL_SEASONS.findIndex((s) => s.from <= md && md <= s.to);
}

function sellSeasonBanner() {
  if (sellSeasonIndex() < 0) return "";
  return `
    <a class="season-banner" href="#/bulk-sell">
      📚 <b>종강이 다가와요!</b> 이번 학기 교재, 한 번에 팔아 보세요 →
    </a>`;
}

// 기간 중 처음 들어오면 알림 한 번 보내기
function maybeSendSeasonNotice() {
  const me = Store.me();
  const i = sellSeasonIndex();
  if (!me || i < 0) return;
  const key = new Date().getFullYear() + "-" + i;
  if (me.seasonNotified === key) return;
  Store.updateMe({ seasonNotified: key });
  // 번호를 고정해서 여러 기기에서 열어도 알림은 한 번만
  const fixedId = "Nseason" + key.replace("-", "") + hashText(me.email);
  Store.notify(me.email, "📚 종강 시즌이에요. 이번 학기 수강 과목 교재를 한 번에 판매 등록해 보세요.", "#/bulk-sell", fixedId);
}

// 글자 → 짧은 영문·숫자 (고정 번호 만들기용)
function hashText(s) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

function BulkSellView() {
  const me = Store.me();
  // 내 수강 과목 교재 중 내가 아직 팔고 있지 않은 책
  const selling = new Set(Store.myListings().filter((l) => l.status !== "판매완료").map((l) => l.bookId));
  const rows = [];
  me.myCourses.forEach((c) => {
    booksForCourse(c.course, c.prof).forEach((b) => {
      if (!selling.has(b.id) && !rows.some((r) => r.book.id === b.id)) rows.push({ book: b, course: c.course });
    });
  });

  $view().innerHTML = `
    <a class="back" href="#/">← 홈</a>
    <h2>이번 학기 책 한 번에 팔기</h2>
    <p class="muted small">내 수강 과목의 교재예요. 팔 책만 체크하고 상태와 가격을 정하면 한꺼번에 등록돼요.</p>
    ${myCoursesEditor()}
    ${rows.length ? `
      <form id="bulk">
        ${rows.map(({ book, course }) => {
          const rec = recommendPrice(book.id, CONFIG.CONDITIONS[1]);
          return `
          <div class="card bulk-row" data-book="${book.id}">
            <label class="check"><input type="checkbox" name="pick"> <b>${esc(book.title)}</b></label>
            <div class="muted small">${esc(findCourse(course)?.name)}</div>
            <div class="row">
              <select name="condition">${CONFIG.CONDITIONS.map((c, i) => `<option ${i === 1 ? "selected" : ""}>${c}</option>`).join("")}</select>
              <input name="price" type="number" min="0" step="500" placeholder="${rec ? "추천 " + rec.price : "가격 (원)"}">
            </div>
            <div class="muted tiny rec">${rec ? `추천가 ${won(rec.price)} · ${esc(rec.basis)}` : ""}</div>
          </div>`;
        }).join("")}
        <p id="err" class="error"></p>
        <button class="btn primary wide">선택한 책 한 번에 등록</button>
      </form>` : `<p class="empty">${me.myCourses.length ? "수강 과목 교재를 이미 다 올렸거나, 구매 교재가 없는 과목이에요." : "위에서 이번 학기 수강 과목을 먼저 추가해 주세요."}</p>`}`;

  bindMyCoursesEditor();

  // 상태를 바꾸면 추천가도 다시 계산
  document.querySelectorAll(".bulk-row").forEach((row) => {
    row.querySelector("[name=condition]").addEventListener("change", (e) => {
      const rec = recommendPrice(row.dataset.book, e.target.value);
      row.querySelector("[name=price]").placeholder = rec ? "추천 " + rec.price : "가격 (원)";
      row.querySelector(".rec").textContent = rec ? `추천가 ${won(rec.price)} · ${rec.basis}` : "";
    });
  });

  on("#bulk", "submit", (e) => {
    e.preventDefault();
    const picked = [...document.querySelectorAll(".bulk-row")].filter((r) => r.querySelector("[name=pick]").checked);
    const err = document.getElementById("err");
    if (!picked.length) return (err.textContent = "팔 책을 하나 이상 체크해 주세요.");
    const items = picked.map((r) => {
      const input = r.querySelector("[name=price]");
      // 가격을 비워 두면 추천가 사용
      const price = input.value === "" ? Number(input.placeholder.replace(/\D/g, "")) : Number(input.value);
      return { bookId: r.dataset.book, condition: r.querySelector("[name=condition]").value, price };
    });
    const bad = items.find((x) => !Number.isInteger(x.price) || x.price <= 0 || x.price > CONFIG.PRICE_MAX);
    if (bad) return (err.textContent = `"${findBook(bad.bookId).title}"의 가격을 입력해 주세요.`);
    items.forEach((x) => Store.createListing({ kind: "book", ...x, description: "", photo: null }));
    go("#/me");
  });
}

// 내 수강 과목 편집 (내 정보, 한 번에 팔기 화면에서 공통 사용)
function myCoursesEditor() {
  const me = Store.me();
  const courses = CATALOG.courses.filter((c) => booksForCourse(c.code).length);
  return `
    <div class="card" id="my-courses">
      <h3>내 수강 과목</h3>
      <div class="chips">
        ${me.myCourses.map((c, i) => `<span class="chip">${esc(findCourse(c.course)?.name)} · ${esc(c.prof)} <button class="x" data-remove="${i}">✕</button></span>`).join("") || `<span class="muted small">아직 없어요.</span>`}
      </div>
      <div class="row">
        <select id="mc-course"><option value="">과목 선택</option>${courses.map((c) => `<option value="${c.code}">${esc(c.name)}</option>`).join("")}</select>
        <select id="mc-prof"></select>
        <button class="btn small-btn" id="mc-add">추가</button>
      </div>
    </div>`;
}

function bindMyCoursesEditor() {
  const courseSel = document.getElementById("mc-course");
  if (!courseSel) return;
  const profSel = document.getElementById("mc-prof");
  courseSel.addEventListener("change", () => {
    const c = findCourse(courseSel.value);
    profSel.innerHTML = c ? c.professors.filter((p) => booksForCourse(c.code, p).length).map((p) => `<option>${esc(p)}</option>`).join("") : "";
  });
  on("#mc-add", "click", () => {
    if (!courseSel.value || !profSel.value) return;
    Store.addMyCourse(courseSel.value, profSel.value);
    render();
  });
  on("[data-remove]", "click", (e) => {
    Store.removeMyCourse(Number(e.currentTarget.dataset.remove));
    render();
  });
}

// ---------------------------------------------------------------------
// 적정가 추천
// ---------------------------------------------------------------------
// 1) 새 책 정가 × 상태별 비율 (정가는 판매자가 입력한 값)
// 2) 판매완료 거래가 있으면 그 가격(상태 차이 보정)을 거래 수에 비례해 더 많이 반영
// 둘 다 없으면 null (추천 안 보여줌)
function recommendPrice(bookId, condition, listPrice = Store.db.listPrices[bookId]) {
  const ratio = CONFIG.PRICE_RATIO[condition] ?? 0.5;
  const base = listPrice ? listPrice * ratio : null;

  const sold = Store.listingsForBook(bookId).filter((l) => l.status === "판매완료");
  const soldAvg = sold.length
    ? sold.reduce((sum, l) => sum + (l.price / (CONFIG.PRICE_RATIO[l.condition] ?? 0.5)) * ratio, 0) / sold.length
    : null;

  if (base === null && soldAvg === null) return null;
  const w = Math.min(sold.length, CONFIG.PRICE_FULL_TRUST_COUNT) / CONFIG.PRICE_FULL_TRUST_COUNT;
  const value = base === null ? soldAvg : soldAvg === null ? base : (1 - w) * base + w * soldAvg;

  const basis = [];
  if (base !== null) basis.push(`정가 ${won(listPrice)} × ${Math.round(ratio * 100)}%`);
  if (sold.length) basis.push(`판매완료 ${sold.length}건 반영`);
  return { price: Math.max(500, Math.round(value / 500) * 500), basis: basis.join(" · ") };
}

// ---------------------------------------------------------------------
// 알림
// ---------------------------------------------------------------------
function AlertsView() {
  const list = Store.myNotifications();
  $view().innerHTML = `
    <h2>알림</h2>
    ${Push.card()}
    ${list.map((n) => `
      <a class="alert-row ${n.read ? "" : "unread"}" href="${n.link}">
        <div>${esc(n.text)}</div>
        <div class="muted tiny">${timeAgo(n.at)}</div>
      </a>`).join("") || `<p class="empty">알림이 없어요. 교재를 찜하면 매물이 올라올 때 알려 드려요.</p>`}`;
  Push.bindCard();
  Store.markAllRead();
  renderHeader(Store.me());
}

// ---------------------------------------------------------------------
// 과목 → 교수 선택 → 필요 교재 + 매물
// ---------------------------------------------------------------------
function CourseView(code, params) {
  const course = findCourse(code);
  if (!course) return ($view().innerHTML = `<p class="empty">과목을 찾을 수 없어요.</p>`);

  // 교수님이 한 분이면 자동 선택
  let prof = params.get("prof");
  if (!prof && course.professors.length === 1) prof = course.professors[0];

  const chips = course.professors.map((p) => `
    <a class="chip ${p === prof ? "active" : ""}"
       href="#/course/${encodeURIComponent(code)}?prof=${encodeURIComponent(p)}">${esc(p)} 교수</a>`).join("");

  let body = `<p class="empty">담당 교수님을 선택하세요.</p>`;
  if (prof) {
    const books = booksForCourse(code, prof);
    body = books.length
      ? `<h3 class="section-title">필요 교재</h3>` + books.map((b) => bookCard(b, code, prof)).join("")
      : `<p class="empty">이 수업은 구매가 필요한 교재가 없어요.<br><span class="small">(수업계획서에 강의노트·PPT 등으로 표시된 경우)</span></p>`;
  }

  $view().innerHTML = `
    <a class="back" href="#/courses">← 과목 목록</a>
    <h2>${esc(course.name)} <span class="muted small">${course.code}</span></h2>
    <h3 class="section-title">담당 교수 선택</h3>
    <div class="chips">${chips}</div>
    ${body}`;
  bindWishButtons();
}

function bookCard(book, code, prof) {
  const listings = sortListings(Store.listingsForBook(book.id));
  const sale = onSale(listings);
  const minPrice = sale.length ? Math.min(...sale.map((l) => l.price)) : null;
  const use = code && book.uses.find((u) => u.course === code && u.professor === prof);
  const others = book.uses.filter((u) => u.course !== code).map((u) => findCourse(u.course)?.name);
  const sellUrl = code
    ? `#/sell?book=${book.id}&course=${encodeURIComponent(code)}&prof=${encodeURIComponent(prof)}`
    : `#/sell?book=${book.id}`;
  const wanted = Store.wantedForBook(book.id).length;

  return `
    <div class="card book-card">
      <div class="book-head">
        <div>
          <span class="tag">${esc(use?.type ?? "교재")}</span>
          <div class="book-title">${esc(book.title)}</div>
          <div class="muted small">${esc([book.author, book.publisher, book.year].filter(Boolean).join(" · "))}</div>
          ${others.length ? `<div class="muted small">${code ? "다른 수업에서도 사용" : "사용 수업"}: ${esc([...new Set(others)].join(", "))}</div>` : ""}
          ${wanted ? `<div class="small accent">🙋 이 책을 구하는 사람 ${wanted}명</div>` : ""}
        </div>
        <div class="stock ${sale.length ? "" : "zero"}">
          ${sale.length ? `매물 ${sale.length} · 최저 ${won(minPrice)}` : "재고 0"}
        </div>
      </div>
      ${listings.map((l) => listingRow(l)).join("") || `<p class="muted small">아직 올라온 매물이 없어요.</p>`}
      <div class="row">
        <a class="btn small-btn" href="${sellUrl}">+ 이 교재 판매하기</a>
        ${wishButton(book.id)}
        ${sale.length ? "" : `<a class="btn small-btn" href="#/wanted/new?book=${book.id}">구해요 올리기</a>`}
      </div>
    </div>`;
}

// ---------------------------------------------------------------------
// 판매글 상세
// ---------------------------------------------------------------------
function ListingView(id) {
  const l = Store.getListing(id);
  if (!l) return ($view().innerHTML = `<p class="empty">삭제된 판매글이에요. <a href="#/">홈으로</a></p>`);
  const mine = l.seller === Store.currentEmail();
  const seller = Store.getUser(l.seller);
  const book = l.kind === "book" ? findBook(l.bookId) : null;

  const usedIn = book
    ? book.uses.map((u) => `<a href="#/course/${encodeURIComponent(u.course)}?prof=${encodeURIComponent(u.professor)}">${esc(findCourse(u.course)?.name)} (${esc(u.professor)})</a>`).join(", ")
    : "";

  let actions;
  if (mine) {
    const buyers = [...new Set(Store.chatsForListing(id).map((c) => c.buyer))];
    actions = `
      <div class="card">
        <h3>판매 상태 관리</h3>
        <p class="muted small">구매자를 정했다면 예약중, 거래가 끝나면 판매완료로 바꿔 주세요. 판매완료가 되면 재고에서 빠지고 새 문의를 받지 않아요.</p>
        <label>상태
          <select id="status">${LISTING_STATUS.map((s) => `<option ${s === l.status ? "selected" : ""}>${s}</option>`).join("")}</select>
        </label>
        <label>구매자
          <select id="buyer">
            <option value="">선택 안 함</option>
            ${buyers.map((b) => `<option value="${esc(b)}" ${b === l.buyer ? "selected" : ""}>${esc(nick(b))}</option>`).join("")}
          </select>
        </label>
        <button class="btn primary" id="save">상태 저장</button>
        <button class="btn danger" id="del">판매글 삭제</button>
      </div>`;
  } else {
    const disabled = l.status === "판매완료";
    actions = `
      <button class="btn primary wide" id="chat" ${disabled ? "disabled" : ""}>
        ${disabled ? "판매완료 · 문의 불가" : "채팅으로 문의하기"}
      </button>
      ${l.status === "예약중" ? `<p class="muted small center">예약중인 매물이에요. 거래가 취소되면 연락받을 수 있게 문의는 가능해요.</p>` : ""}`;
  }

  $view().innerHTML = `
    <a class="back" href="javascript:history.back()">← 뒤로</a>
    ${thumb(l, "big")}
    <div class="card">
      <div>${statusBadge(l.status)} <span class="tag">${l.kind === "book" ? "교재" : "일반 물품"}</span></div>
      <h2>${esc(listingTitle(l))}</h2>
      ${book ? `<p class="muted small">${esc([book.author, book.publisher].filter(Boolean).join(" · "))}</p><p class="small">사용 수업: ${usedIn}</p>` : ""}
      <p class="price">${won(l.price)}</p>
      <p>상태: <b>${esc(l.condition)}</b></p>
      ${l.description ? `<p class="desc">${esc(l.description)}</p>` : ""}
      <p class="muted small">${timeAgo(l.createdAt)} 등록 · 현장 직거래만 가능</p>
      ${book ? `<div class="row">${wishButton(book.id)} <a class="small" href="#/book/${book.id}">이 책의 다른 매물 보기</a></div>` : ""}
    </div>
    <div class="card seller">
      <div><b>${esc(seller?.nickname)}</b>${mine ? " (나)" : ""}</div>
      <div class="trust">${seller ? seller.trust.toFixed(1) : "-"} <span class="small">신뢰 지수</span></div>
    </div>
    ${actions}`;

  bindWishButtons();
  if (mine) {
    on("#save", "click", () => {
      const status = document.getElementById("status").value;
      const buyer = document.getElementById("buyer").value || null;
      Store.updateListing(id, { status, buyer });
      // 구매자와의 채팅방에 알림 남기기
      const chat = Store.chatsForListing(id).find((c) => c.buyer === buyer);
      if (chat && status !== "판매중") Store.sendMessage(chat.id, `판매자가 상태를 '${status}'(으)로 바꿨어요.`, "system");
      render();
    });
    on("#del", "click", () => {
      if (!confirm("판매글을 삭제할까요?")) return;
      Store.deleteListing(id);
      go("#/me");
    });
  } else {
    on("#chat", "click", () => {
      const chat = Store.openChat(id);
      go("#/chat/" + chat.id);
    });
  }
}

// ---------------------------------------------------------------------
// 판매글 등록
// ---------------------------------------------------------------------
function SellView(params) {
  const kind = params.get("kind") === "item" ? "item" : "book";
  const preBook = params.get("book");
  // 교재만 정해서 들어오면(구해요·찜에서) 그 교재를 쓰는 첫 과목·교수를 골라 둠
  const firstUse = preBook ? findBook(preBook)?.uses[0] : null;
  const preCourse = params.get("course") || firstUse?.course || "";
  const preProf = params.get("prof") || firstUse?.professor || "";
  const sellableCourses = CATALOG.courses.filter((c) => booksForCourse(c.code).length);
  const conditions = kind === "book" ? CONFIG.CONDITIONS : CONFIG.ITEM_CONDITIONS;

  $view().innerHTML = `
    <a class="back" href="javascript:history.back()">← 뒤로</a>
    <h2>판매글 등록</h2>
    <div class="tabs">
      <a href="#/sell" class="${kind === "book" ? "active" : ""}">교재</a>
      <a href="#/sell?kind=item" class="${kind === "item" ? "active" : ""}">일반 물품</a>
    </div>
    <form id="f" class="card">
      ${kind === "book" ? `
        <div class="scan">
          <b>📷 표지 사진으로 교재 찾기</b>
          <p class="muted small">표지를 찍으면 글자를 읽어서 과목·교수·교재를 자동으로 채워 드려요. 안 맞으면 아래에서 직접 고르면 돼요.</p>
          <div class="scan-btns">
            <label class="btn small-btn scan-btn">📷 사진 찍기
              <input class="cover-input" type="file" accept="image/*" capture="environment" hidden>
            </label>
            <label class="btn small-btn scan-btn">🖼️ 앨범에서 고르기
              <input class="cover-input" type="file" accept="image/*" hidden>
            </label>
          </div>
          <div id="scan-result"></div>
        </div>
        <label>🔍 교재 검색으로 고르기</label>
        ${bookPickerHtml(null)}
        <p class="muted small">검색해서 고르면 아래 과목·교수·교재가 자동으로 채워져요.</p>
        <label>과목
          <input class="course-q" type="search" placeholder="🔍 과목명, 과목코드, 교수님으로 검색" autocomplete="off">
          <p class="muted small course-q-info" hidden></p>
          <select name="course" required>
            <option value="">과목 선택</option>
            ${sellableCourses.map((c) => `<option value="${c.code}" ${c.code === preCourse ? "selected" : ""}>${esc(c.name)} (${c.code})</option>`).join("")}
          </select>
        </label>
        <label>교수<select name="prof" required></select></label>
        <label>교재<select name="book" required></select></label>
      ` : `
        <label>물품 이름<input name="title" maxlength="40" placeholder="예: 공학용 계산기" value="${esc(params.get("title") || "")}" required></label>
      `}
      <p id="demand" class="small accent"></p>
      <label>상태
        <select name="condition">${conditions.map((c) => `<option>${c}</option>`).join("")}</select>
      </label>
      ${kind === "book" ? `<label>새 책 정가 (원, 선택 · 적정가 추천에 쓰여요)<input name="listPrice" type="number" min="0" step="100" placeholder="책 뒤표지의 가격"></label>` : ""}
      <label>가격 (원)<input name="price" type="number" min="0" max="${CONFIG.PRICE_MAX}" step="500" placeholder="예: 8000" required></label>
      <div id="rec" class="rec-box" hidden>
        💡 추천가 <b id="rec-price"></b> <span id="rec-basis" class="muted tiny"></span>
        <button type="button" class="btn small-btn" id="use-rec">이 가격 쓰기</button>
      </div>
      <label>설명 (선택)<textarea name="description" rows="3" maxlength="300" placeholder="필기 여부, 거래 가능 시간 등"></textarea></label>
      <label>사진 (선택)<input name="photo" type="file" accept="image/*"></label>
      <p id="err" class="error"></p>
      <button class="btn primary wide">등록하기</button>
    </form>`;

  const form = document.getElementById("f");

  // 과목 → 교수 → 교재 선택 상자 연결
  if (kind === "book") {
    const fillProfs = (selectedProf, selectedBook) => {
      const course = findCourse(form.course.value);
      const profs = course ? course.professors.filter((p) => booksForCourse(course.code, p).length) : [];
      form.prof.innerHTML = profs.map((p) => `<option ${p === selectedProf ? "selected" : ""}>${esc(p)}</option>`).join("");
      fillBooks(selectedBook);
    };
    const fillBooks = (selectedBook) => {
      const books = form.course.value ? booksForCourse(form.course.value, form.prof.value) : [];
      form.book.innerHTML = books.map((b) => `<option value="${b.id}" ${b.id === selectedBook ? "selected" : ""}>${esc(b.title)}</option>`).join("");
    };
    form.course.addEventListener("change", () => fillProfs());

    // 과목 검색: 입력한 글자에 맞는 과목만 선택 상자에 남김 (하나뿐이면 바로 선택)
    const courseQ = form.querySelector(".course-q");
    const courseInfo = form.querySelector(".course-q-info");
    courseQ.addEventListener("input", () => {
      const q = courseQ.value.trim().toLowerCase();
      const words = q.split(/\s+/).filter(Boolean);
      const found = sellableCourses.filter((c) => {
        const t = [c.name, c.code, ...c.professors].join(" ").toLowerCase();
        return words.every((w) => t.includes(w));
      });
      const keep = found.some((c) => c.code === form.course.value) ? form.course.value : "";
      form.course.innerHTML =
        `<option value="">${q ? `검색 결과 ${found.length}개 중 선택` : "과목 선택"}</option>` +
        found.map((c) => `<option value="${c.code}" ${c.code === keep ? "selected" : ""}>${esc(c.name)} (${c.code}) · ${esc(c.professors.slice(0, 3).join(", "))}</option>`).join("");
      courseInfo.hidden = !q;
      courseInfo.textContent = found.length ? `맞는 과목 ${found.length}개` : "맞는 과목이 없어요. 다른 글자로 찾아보세요.";
      if (found.length === 1) form.course.value = found[0].code;
      if (form.course.value !== keep || found.length === 1) fillProfs();
    });
    form.prof.addEventListener("change", () => fillBooks());
    fillProfs(preProf, preBook);

    // 교재·상태·정가가 바뀔 때마다 구하는 사람 수와 추천가 다시 보여주기
    let currentRec = null;
    let lastBookId = null;
    const updateHints = () => {
      const bookId = form.book.value;
      const wanted = bookId ? Store.wantedForBook(bookId).length : 0;
      const wishes = bookId ? Store.wishCount(bookId) : 0;
      const parts = [wanted && `구하는 사람 ${wanted}명`, wishes && `찜한 사람 ${wishes}명`].filter(Boolean);
      document.getElementById("demand").textContent = parts.length ? `🙋 이 책을 기다리는 사람: ${parts.join(", ")} · 등록하면 바로 알림이 가요.` : "";
      // 교재가 바뀌었을 때만 저장된 정가를 불러옴 (입력 중인 값은 그대로)
      if (bookId !== lastBookId) form.listPrice.value = Store.db.listPrices[bookId] || "";
      lastBookId = bookId;
      // 지금 입력 중인 정가로 추천가 계산
      const rec = bookId ? recommendPrice(bookId, form.condition.value, Number(form.listPrice.value) || undefined) : null;

      currentRec = rec;
      document.getElementById("rec").hidden = !rec;
      if (rec) {
        document.getElementById("rec-price").textContent = won(rec.price);
        document.getElementById("rec-basis").textContent = `(${rec.basis})`;
      }
    };
    document.getElementById("use-rec").addEventListener("click", () => {
      if (currentRec) form.price.value = currentRec.price;
    });
    ["change", "input"].forEach((ev) => form.addEventListener(ev, (e) => {
      if (["course", "prof", "book", "condition", "listPrice"].includes(e.target.name)) updateHints();
    }));
    updateHints();

    // 교재 하나를 고르면 그 교재를 쓰는 첫 과목·교수로 선택 상자를 채움
    const selectBook = (book) => {
      const use = book.uses[0];
      if (courseQ.value) {
        courseQ.value = ""; // 과목 검색 중이었으면 전체 목록으로 되돌린 뒤 선택
        courseQ.dispatchEvent(new Event("input"));
      }
      form.course.value = use.course;
      fillProfs(use.professor, book.id);
      updateHints();
    };
    setupCoverScan(form, selectBook);
    bindBookPicker(form.querySelector(".book-picker"), selectBook);
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = document.getElementById("err");
    const price = Number(form.price.value);
    if (!Number.isInteger(price) || price < 0 || price > CONFIG.PRICE_MAX) {
      err.textContent = `가격은 0 ~ ${won(CONFIG.PRICE_MAX)} 사이의 숫자로 입력해 주세요.`;
      return;
    }
    if (kind === "book" && !form.book.value) {
      err.textContent = "교재를 선택해 주세요.";
      return;
    }
    // 사진을 따로 안 올렸으면 표지 인식에 쓴 사진을 판매글 사진으로 사용
    const file = form.photo.files[0] || (kind === "book" && form.coverFile);
    const data = {
      kind,
      price,
      condition: form.condition.value,
      description: form.description.value.trim(),
      photo: file ? await resizeImage(file) : null,
    };
    if (kind === "book") {
      data.bookId = form.book.value;
      const listPrice = Number(form.listPrice.value);
      if (listPrice > 0) Store.setListPrice(data.bookId, listPrice); // 다음 판매자도 추천가를 볼 수 있게 저장
    }
    else data.title = form.title.value.trim();

    try {
      const listing = Store.createListing(data);
      go("#/listing/" + listing.id);
    } catch (ex) {
      err.textContent = "저장 공간이 부족해요. 사진 없이 다시 시도해 주세요.";
    }
  });
}

// 표지 사진 → 글자 읽기 → "이 책이 맞나요?" 후보 → 선택 상자 자동 채우기
function setupCoverScan(form, selectBook) {
  const box = document.getElementById("scan-result");

  // "사진 찍기"(카메라)와 "앨범에서 고르기"(갤러리) 두 버튼 모두 같은 처리
  form.querySelectorAll(".cover-input").forEach((input) => input.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    form.coverFile = file;
    box.innerHTML = `<p class="small">글자 읽는 중… <span id="ocr-pct">0</span>% <span class="muted">(처음엔 10~30초 걸려요)</span></p>`;

    let candidates;
    try {
      const text = await CoverScan.readText(file, (p) => {
        const el = document.getElementById("ocr-pct");
        if (el) el.textContent = Math.round(p * 100);
      });
      candidates = CoverScan.findBooks(text);
    } catch (ex) {
      box.innerHTML = `<p class="error">${esc(ex.message)} 아래에서 직접 선택해 주세요.</p>`;
      return;
    }

    if (!candidates.length) {
      box.innerHTML = `<p class="error">수업계획서 교재 중에서 맞는 책을 찾지 못했어요. 제목이 크게 보이게 다시 찍거나, 아래 🔍 교재 검색에 책 이름을 입력해 주세요.</p>`;
      return;
    }

    box.innerHTML = `
      <p class="small"><b>이 책이 맞나요?</b></p>
      ${candidates.map(({ book, score }) => `
        <div class="candidate">
          <div>
            <div class="small"><b>${esc(book.title)}</b></div>
            <div class="muted tiny">${esc(book.author)} · ${esc(book.uses.map((u) => findCourse(u.course)?.name).filter((v, i, a) => a.indexOf(v) === i).join(", "))} · 일치도 ${Math.round(score * 100)}%</div>
          </div>
          <button type="button" class="btn small-btn" data-book="${book.id}">맞아요</button>
        </div>`).join("")}
      <button type="button" class="link small" id="none">다 아니에요 (직접 선택)</button>`;

    box.querySelectorAll("[data-book]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const book = findBook(btn.dataset.book);
        selectBook(book);
        box.innerHTML = `<p class="small accent">✓ "${esc(book.title)}"(으)로 채웠어요. 수강한 과목·교수가 다르면 아래에서 바꿔 주세요.</p>`;
      })
    );
    document.getElementById("none").addEventListener("click", () => {
      box.innerHTML = `<p class="muted small">아래 🔍 교재 검색에 책 이름을 입력하거나 과목·교수·교재를 직접 선택해 주세요.</p>`;
    });
  }));
}

// ---------------------------------------------------------------------
// 채팅
// ---------------------------------------------------------------------
function ChatListView() {
  const me = Store.currentEmail();
  const chats = Store.myChats();
  $view().innerHTML = `
    <h2>채팅</h2>
    ${chats.map((c) => {
      const l = Store.getListing(c.listingId);
      const other = c.seller === me ? c.buyer : c.seller;
      const last = c.messages[c.messages.length - 1];
      return `
        <a class="listing-row" href="#/chat/${c.id}">
          ${l ? thumb(l) : thumb({ kind: "item" })}
          <div class="listing-info">
            <div><b>${esc(nick(other))}</b> <span class="muted small">${c.seller === me ? "구매 문의" : "판매자"}</span></div>
            <div class="small">${esc(l ? listingTitle(l) : "삭제된 판매글")}</div>
            <div class="muted small">${last ? esc(last.text) + " · " + timeAgo(last.at) : "대화를 시작해 보세요"}</div>
          </div>
        </a>`;
    }).join("") || `<p class="empty">아직 채팅이 없어요. 매물에서 "채팅으로 문의하기"를 눌러 보세요.</p>`}`;
}

function ChatView(id) {
  const chat = Store.getChat(id);
  const me = Store.currentEmail();
  if (!chat || (chat.seller !== me && chat.buyer !== me)) {
    return ($view().innerHTML = `<p class="empty">채팅방을 찾을 수 없어요.</p>`);
  }
  const l = Store.getListing(chat.listingId);
  const iAmSeller = chat.seller === me;
  const other = iAmSeller ? chat.buyer : chat.seller;

  // 판매완료됐는데 이 채팅의 구매자가 아니면 대화 막기
  const closed = !l || (l.status === "판매완료" && l.buyer !== chat.buyer);
  // 이 채팅의 구매자가 산 경우 → 후기 남기기 가능
  const canReview = l && !iAmSeller && l.status === "판매완료" && l.buyer === me && !chat.reviewed;

  const messages = chat.messages.map((m) => {
    if (m.type === "system") return `<div class="msg system">${esc(m.text)}</div>`;
    const mineMsg = m.from === me;
    let extra = "";
    if (m.type === "offer" && !mineMsg && iAmSeller && !m.accepted && l?.status === "판매중") {
      extra = `<button class="btn small-btn accept" data-at="${m.at}">이 가격으로 예약하기</button>`;
    }
    return `
      <div class="msg ${mineMsg ? "mine" : ""} ${m.type}">
        <div class="bubble">${esc(m.text)}</div>
        ${extra}
        <div class="muted tiny">${timeAgo(m.at)}</div>
      </div>`;
  }).join("");

  $view().innerHTML = `
    <a class="back" href="#/chats">← 채팅 목록</a>
    <div class="chat-head">
      <div><b>${esc(nick(other))}</b> <span class="muted small">${esc(trustText(other))}</span></div>
      ${l ? `<a href="#/listing/${l.id}" class="small">${esc(listingTitle(l))} · ${won(l.price)} ${statusBadge(l.status)}</a>` : ""}
    </div>

    ${iAmSeller && l && l.status !== "판매완료" ? `
      <div class="chat-tools">
        ${l.status === "판매중" ? `<button class="btn small-btn" id="reserve">이 분과 예약하기</button>` : ""}
        <button class="btn small-btn" id="sold">이 분에게 판매완료</button>
      </div>` : ""}

    ${canReview ? `
      <div class="card review">
        <b>거래는 어떠셨나요?</b> 후기는 판매자 신뢰 지수에 반영돼요.
        <div class="row">
          <button class="btn" id="good">😊 좋았어요 (+${CONFIG.TRUST.GOOD_REVIEW})</button>
          <button class="btn" id="bad">😞 별로예요 (${CONFIG.TRUST.BAD_REVIEW})</button>
        </div>
      </div>` : ""}

    <div class="messages" id="messages">${messages || `<p class="empty small">만날 장소와 가격을 이야기해 보세요. 거래는 교내 현장 직거래만 가능해요.</p>`}</div>

    ${closed ? `<p class="notice">판매완료된 매물이라 대화를 더 보낼 수 없어요.</p>` : `
      <div class="chips places">
        ${CONFIG.MEET_PLACES.map((p) => `<button class="chip place" data-place="${esc(p)}">📍 ${esc(p)}</button>`).join("")}
      </div>
      <form id="send" class="send">
        <input name="text" placeholder="메시지 입력" autocomplete="off">
        <button class="btn primary">전송</button>
      </form>
      ${!iAmSeller && l?.status === "판매중" ? `
        <form id="offer" class="send">
          <input name="price" type="number" min="0" step="500" placeholder="가격 제안 (원)">
          <button class="btn">제안</button>
        </form>` : ""}`}

    <button class="link danger small" id="report">🚨 ${esc(nick(other))} 님 신고하기</button>`;

  const box = document.getElementById("messages");
  box.scrollTop = box.scrollHeight;

  on("#send", "submit", (e) => {
    e.preventDefault();
    const text = e.target.text.value.trim();
    if (!text) return;
    Store.sendMessage(id, text);
    render();
  });
  on(".place", "click", (e) => {
    Store.sendMessage(id, `📍 거래 장소 제안: ${e.currentTarget.dataset.place}`, "place");
    render();
  });
  on("#offer", "submit", (e) => {
    e.preventDefault();
    const price = Number(e.target.price.value);
    if (!price || price < 0) return;
    Store.sendMessage(id, `💰 ${won(price)}에 사고 싶어요`, "offer", { price });
    render();
  });
  on(".accept", "click", (e) => {
    const msg = chat.messages.find((m) => String(m.at) === e.currentTarget.dataset.at);
    msg.accepted = true;
    Store.saveChat(chat);
    Store.updateListing(l.id, { status: "예약중", buyer: chat.buyer, price: msg.price });
    Store.sendMessage(id, `${won(msg.price)}에 합의했어요. 판매자가 예약중으로 바꿨어요.`, "system");
    render();
  });
  on("#reserve", "click", () => {
    Store.updateListing(l.id, { status: "예약중", buyer: chat.buyer });
    Store.sendMessage(id, "판매자가 예약중으로 바꿨어요.", "system");
    render();
  });
  on("#sold", "click", () => {
    if (!confirm(`${nick(chat.buyer)} 님에게 판매완료 처리할까요? 다른 문의는 더 받지 않아요.`)) return;
    Store.updateListing(l.id, { status: "판매완료", buyer: chat.buyer });
    Store.sendMessage(id, "거래가 완료됐어요. 구매자는 후기를 남길 수 있어요.", "system");
    render();
  });
  on("#good", "click", () => { Store.leaveReview(id, true, ""); render(); });
  on("#bad", "click", () => { Store.leaveReview(id, false, ""); render(); });
  on("#report", "click", () => {
    const reason = prompt(
      `신고 사유를 적어 주세요.\n※ 사실이 아닌 신고로 판정되면 신고한 분의 신뢰 지수가 ${CONFIG.TRUST.FALSE_REPORT} 내려가요.`
    );
    if (!reason || !reason.trim()) return;
    Store.createReport({ target: other, chatId: id, reason: reason.trim() });
    Store.sendMessage(id, "신고가 접수됐어요.", "system");
    render();
  });
}

// ---------------------------------------------------------------------
// 내 정보
// ---------------------------------------------------------------------
function MeView() {
  const me = Store.me();
  const t = CONFIG.TRUST;
  const pct = Math.round((me.trust / t.MAX) * 100);
  const myListings = sortListings(Store.myListings());
  const myReports = Store.db.reports.filter((r) => r.reporter === me.email);
  const myWanted = Store.db.wanted.filter((w) => w.user === me.email);

  $view().innerHTML = `
    <div class="card">
      <h2>${esc(me.nickname)}</h2>
      <p class="muted small">${esc(me.email)} · 학번 ${esc(Store.myProfile().studentId ?? "-")}</p>
      <div class="trust-meter">
        <div class="trust-big">${me.trust.toFixed(1)}<span class="small"> 신뢰 지수</span></div>
        <div class="bar"><div style="width:${pct}%"></div></div>
      </div>
      <details>
        <summary class="small">신뢰 지수 변동 기록 · 규칙</summary>
        <ul class="small">
          ${me.trustLog.slice().reverse().map((x) => `<li>${x.delta > 0 ? "+" : ""}${x.delta} · ${esc(x.reason)} <span class="muted">${timeAgo(x.at)}</span></li>`).join("")}
        </ul>
        <p class="muted small">
          기본 ${t.START} · 좋은 후기 +${t.GOOD_REVIEW} · 나쁜 후기 ${t.BAD_REVIEW} ·
          사기 확인 ${t.FRAUD_CONFIRMED} · 허위 신고 시 신고자 ${t.FALSE_REPORT}
        </p>
      </details>
    </div>

    ${myCoursesEditor()}
    <a class="btn wide" href="#/bulk-sell">📚 수강 과목 교재 한 번에 팔기</a>

    <h3 class="section-title">찜한 교재 (${me.wishlist.length})</h3>
    ${me.wishlist.map((id) => findBook(id)).filter(Boolean).map(bookResult).join("") || `<p class="muted small">교재를 찜하면 매물이 올라올 때 알림을 받아요.</p>`}

    <h3 class="section-title">내 구해요 글 (${myWanted.length})</h3>
    ${myWanted.map((w) => `
      <div class="card wanted">
        <div class="listing-title">🙋 ${esc(wantedTitle(w))} ${w.done ? `<span class="tag">구했어요</span>` : ""}</div>
        <div class="muted small">${w.maxPrice ? `희망 ${won(w.maxPrice)} 이하` : "가격 협의"} · ${timeAgo(w.at)}</div>
        <div class="row">
          ${w.done ? "" : `<button class="btn small-btn" data-wanted-done="${w.id}">구했어요</button>`}
          <button class="btn small-btn danger" data-wanted-del="${w.id}">삭제</button>
        </div>
      </div>`).join("") || `<p class="muted small">찾는 책이 없으면 홈 > 구해요에서 글을 올려 보세요.</p>`}

    <h3 class="section-title">내 판매글 (${myListings.length})</h3>
    ${myListings.map((l) => listingRow(l, { showTitle: true })).join("") || `<p class="empty small">아직 판매글이 없어요.</p>`}

    <h3 class="section-title">받은 후기 (${me.reviews.length})</h3>
    ${me.reviews.map((r) => `<p class="small">${r.good ? "😊 좋았어요" : "😞 별로예요"} · ${esc(nick(r.from))} <span class="muted">${timeAgo(r.at)}</span></p>`).join("") || `<p class="muted small">아직 받은 후기가 없어요.</p>`}

    ${myReports.length ? `
      <h3 class="section-title">내가 한 신고</h3>
      ${myReports.map((r) => `<p class="small">${esc(nick(r.target))} · ${esc(r.reason)} · <b>${r.status}</b></p>`).join("")}` : ""}

    <div class="card">
      ${Push.card()}
      <button class="btn wide" id="logout">로그아웃</button>
      ${Store.isCloud() ? "" : `<p class="muted small">시연 팁: 탭을 하나 더 열고 다른 메일로 가입하면 두 계정끼리 채팅을 주고받을 수 있어요.</p>`}
      ${Store.canModerate() ? `<a class="btn wide" href="#/admin">신고 처리 화면${Store.isCloud() ? " (관리자)" : " (시연용 관리자)"}</a>` : ""}
      ${Store.isCloud() ? "" : `<button class="btn danger wide" id="reset">데이터 초기화 (예시 데이터로 되돌리기)</button>`}
    </div>`;

  bindMyCoursesEditor();
  bindWishButtons();
  on("[data-wanted-done]", "click", (e) => { Store.updateWanted(e.currentTarget.dataset.wantedDone, { done: true }); render(); });
  on("[data-wanted-del]", "click", (e) => { Store.deleteWanted(e.currentTarget.dataset.wantedDel); render(); });
  Push.bindCard();
  on("#logout", "click", async () => { await Auth.logout(); go("#/"); });
  on("#reset", "click", () => {
    if (!confirm("모든 계정·판매글·채팅을 지우고 예시 데이터로 되돌릴까요?")) return;
    Store.reset();
    Store.setSession(null);
    go("#/");
  });
}

// ---------------------------------------------------------------------
// 신고 처리 (시연용 관리자)
// ---------------------------------------------------------------------
function AdminView() {
  if (!Store.canModerate()) return ($view().innerHTML = `<p class="empty">관리자만 볼 수 있는 화면이에요.</p>`);
  const reports = [...Store.db.reports].reverse();
  $view().innerHTML = `
    <a class="back" href="#/me">← 내 정보</a>
    <h2>신고 처리 ${Store.isCloud() ? "" : `<span class="tag">시연용</span>`}</h2>
    <p class="muted small">${Store.isCloud() ? "관리자만 볼 수 있어요." : "실제 서비스에서는 운영자만 볼 수 있는 화면이에요."} 채팅 기록을 확인하고 판정합니다.</p>
    ${reports.map((r) => `
      <div class="card">
        <div><b>${esc(nick(r.reporter))}</b> → <b>${esc(nick(r.target))}</b> <span class="muted small">${timeAgo(r.at)}</span></div>
        <p>${esc(r.reason)}</p>
        <a class="small" href="#/chat/${r.chatId}">채팅 기록 보기</a>
        ${r.status === "접수" ? `
          <div class="row">
            <button class="btn danger" data-id="${r.id}" data-result="사기 확인">사기 확인 (${CONFIG.TRUST.FRAUD_CONFIRMED})</button>
            <button class="btn" data-id="${r.id}" data-result="허위 신고">허위 신고 (신고자 ${CONFIG.TRUST.FALSE_REPORT})</button>
            <button class="btn" data-id="${r.id}" data-result="기각">기각</button>
          </div>` : `<p>처리 결과: <b>${r.status}</b></p>`}
      </div>`).join("") || `<p class="empty">접수된 신고가 없어요.</p>`}`;

  on("[data-result]", "click", (e) => {
    Store.resolveReport(e.currentTarget.dataset.id, e.currentTarget.dataset.result);
    render();
  });
}

// ---------------------------------------------------------------------
// 시작
// ---------------------------------------------------------------------
async function start() {
  window.addEventListener("hashchange", render);

  try {
    await loadFirebaseIfNeeded();
  } catch (e) {
    // Firebase를 못 불러오면(인터넷 없음 등) 시연 모드로 계속 진행
    console.warn("Firebase 사용 불가, 시연 모드로 전환:", e.message);
    Auth.firebaseFailed = true;
  }

  if (Auth.isFirebase()) startFirebase();
  else startLocal();
}

// 실제 서비스: Firebase 로그인 (+ USE_FIRESTORE 면 Firestore 로 모든 기기가 같은 데이터)
function startFirebase() {
  if (CONFIG.USE_FIRESTORE) {
    Store.mode = "cloud";
    Store.connecting = true;
    // 다른 사람이 바꾼 데이터가 도착하면 화면 갱신 (입력 중인 화면은 그대로 둠)
    Store.onChange = () => {
      const page = parseHash().parts[0] || "";
      if (["chat", "chats", "me", "listing", "alerts", "", "book", "course"].includes(page) && !isTyping()) render();
      else renderHeader(Store.me());
    };
    // 나에게 새 알림이 오면 🔔 숫자 + 휴대폰 알림
    Store.onNewNotification = (n) => {
      renderHeader(Store.me());
      if (!n.read) Push.show(n);
    };
  } else {
    Store.load();
    Store.connecting = true;
  }
  render();
  firebase.auth().onAuthStateChanged(onFirebaseUser);
}

// 로그인 상태가 바뀔 때
async function onFirebaseUser(user) {
  if (!user) {
    stopVerifyPolling();
    if (Store.isCloud()) Store.disconnect();
    Store.setSession(null);
    Store.connecting = false;
    LoginView.step = "email";
    return render();
  }
  if (!user.emailVerified) {
    Store.connecting = false;
    return LoginView.set({ step: "verify", error: "", info: "" });
  }
  stopVerifyPolling();
  const email = user.email.toLowerCase();
  if (Store.isCloud()) {
    Store.connecting = true;
    render();
    await Store.connect(email);
  }
  Store.connecting = false;
  LoginView.error = LoginView.info = "";
  onVerified(email);
  if (Store.getUser(email)) Push.registerDevice();
}

// 메일 인증을 마쳤는지 확인하고, 됐으면 다음 단계로
async function checkVerifiedAndContinue(showError) {
  const ok = await Auth.checkVerified().catch(() => false);
  if (ok) onFirebaseUser(firebase.auth().currentUser);
  else if (showError) LoginView.set({ error: "아직 인증이 안 됐어요. 메일의 링크를 눌렀는지 확인해 주세요.", info: "" });
}

// 인증 화면에 있는 동안: 4초마다, 그리고 앱으로 돌아왔을 때 자동 확인
let verifyTimer = null;
function startVerifyPolling() {
  if (verifyTimer) return;
  verifyTimer = setInterval(() => checkVerifiedAndContinue(false), 4000);
  document.addEventListener("visibilitychange", onVisibleCheck);
}
function stopVerifyPolling() {
  clearInterval(verifyTimer);
  verifyTimer = null;
  document.removeEventListener("visibilitychange", onVisibleCheck);
}
function onVisibleCheck() {
  if (document.visibilityState === "visible") checkVerifiedAndContinue(false);
}

// 시연 모드: localStorage (이 브라우저 안에서만)
function startLocal() {
  Store.load();
  // 다른 탭에서 데이터가 바뀌면(예: 상대가 채팅을 보냄) 화면 새로고침
  window.addEventListener("storage", (e) => {
    if (e.key !== DB_KEY) return;
    Store.load();
    const page = parseHash().parts[0];
    if (["chat", "chats", "me", "listing"].includes(page) && !isTyping()) render();
    else renderHeader(Store.me());
  });
  render();
}

// 글자를 입력하는 중이면 화면을 다시 그리지 않음 (입력 내용이 날아가지 않게)
function isTyping() {
  const el = document.activeElement;
  return el && ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) && el.value !== "";
}

start();
