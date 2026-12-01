# 한동 당근 (웹 시제품)

과목·교수별로 찾는 한동대 학생 전용 중고 교재·물품 거래 사이트. 공학설계입문 최종 프로젝트 7조.

## 실행 방법

배포 주소: **https://davidkim070328.github.io/handong-carrot/** (GitHub `main`에 올리면 1~2분 뒤 자동 반영)

내 컴퓨터에서 열 때는 로그인이 **실제 한동대 메일 인증(Firebase)** 이라 로컬 서버로 열어야 합니다.

```bash
cd handong-carrot
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000
```

(Windows에서 `python3`가 안 되면 `python -m http.server 8000` 또는 `py -m http.server 8000`)

`index.html`을 더블클릭해서 열면 Firebase가 동작할 수 없어서 **자동으로 시연 모드**(화면에 인증 코드 표시)로 바뀝니다. 인터넷이 없는 발표장에서는 이렇게 열면 됩니다.

### 시연 순서 예시
1. 아무 `@handong.ac.kr` 메일로 가입 → 화면에 나온 6자리 코드 입력 → 학번·닉네임 입력
2. 홈에서 "공학설계" 검색 → 과목 선택 → 교수님 선택 → 필요 교재·매물 수·최저가 확인
3. "+ 이 교재 판매하기"로 판매글 등록
4. **새 탭**을 열고 다른 메일로 가입 → 같은 매물에서 "채팅으로 문의하기"
   (탭마다 로그인이 따로라서 두 계정끼리 채팅이 실시간으로 오갑니다)
   - 판매하기 전에 구매자 탭에서 그 책을 **찜**해 두면, 등록하는 순간 구매자 🔔에 알림이 와요.
5. 구매자가 장소 제안·가격 제안 → 판매자가 "이 가격으로 예약하기" → "판매완료"
6. 구매자가 후기 남기기 → 판매자 신뢰 지수 변동 확인
7. 신고하기 → 내 정보 > 신고 처리 화면에서 "사기 확인 / 허위 신고" 판정 → 지수 변동 확인

처음 열면 `[예시]`가 붙은 가상 판매자·매물이 들어 있습니다. 내 정보 > "데이터 초기화"로 되돌릴 수 있습니다.

## 휴대폰 앱으로 쓰기 (PWA)

앱스토어 없이 휴대폰 홈 화면에 아이콘으로 설치할 수 있습니다. **인터넷 주소(https)로 올린 뒤**에 동작합니다 (GitHub Pages 배포 후).

- **안드로이드(Chrome):** 홈 화면 위에 "📱 앱으로 설치하세요 → 설치" 버튼이 뜹니다. 안 뜨면 Chrome 메뉴(⋮) → "앱 설치" 또는 "홈 화면에 추가".
- **아이폰(Safari):** 아래 공유 버튼(⬆️) → "홈 화면에 추가".
- 설치하면 주소창 없이 앱처럼 열리고, 인터넷이 끊겨도 화면이 열립니다(저장된 데이터 기준).
- PC에서 `http://localhost:8000`으로 열어도 Chrome 주소창 오른쪽에 설치 아이콘이 나타나 바로 시험해 볼 수 있습니다.

관련 파일: `manifest.webmanifest`(이름·아이콘·색), `sw.js`(오프라인 캐시), `js/pwa.js`(설치 버튼), `icons/`.
새 JS/CSS 파일을 추가하면 `sw.js`의 `APP_FILES`에도 넣어 주세요.

참고: 아이폰에서 앱으로 설치한 뒤 Firebase 로그인 메일의 링크를 누르면 Safari에서 열립니다. 설치 앱에서 로그인하려면 시연 모드를 쓰거나, 먼저 Safari에서 로그인한 뒤 설치하는 쪽이 편합니다.

## 기능 ↔ 요구사항

| 기능 | 위치 |
|---|---|
| 홈: 최신 매물 피드 + 통합 검색(책 이름·저자·과목·교수·물품) | `HomeView`, `feedResults` |
| 과목·교수로 찾기 (보조 화면, 홈의 "내 수강 과목" 바로가기) | `CoursesView`, `CourseView` |
| 찜 → 매물이 올라오면 알림(🔔) | `Store.toggleWish`, `Store.notifyInterested`, `AlertsView` |
| 구해요 글 (교재/일반 물품), 판매자에게 "구하는 사람 N명" 표시 | `WantedNewView`, `wantedList` |
| 학기말 "팔 책 정리" 배너·알림 + 수강 과목 교재 한 번에 등록 | `sellSeasonBanner`, `BulkSellView`, 기간은 `CONFIG.SELL_SEASONS` |
| 적정가 추천 (정가 × 상태 비율 → 판매완료 거래가 쌓일수록 실제 거래가 반영) | `recommendPrice`, 비율은 `CONFIG.PRICE_RATIO` |
| 매물 수·최저가, 판매글 0개 = 재고 0 | `bookCard`, `onSale` |
| 한 교재가 여러 과목/교수에 연결 | `catalog.js`의 `uses` |
| 판매글 등록 (교재 / 일반 물품, 상태·가격·사진) | `SellView` |
| 표지 사진으로 교재 자동 인식 (브라우저 OCR → "이 책이 맞나요?" 확인) | `js/coverScan.js`, `setupCoverScan` |
| 판매중 / 예약중 / 판매완료 직접 변경, 판매완료면 채팅 버튼 비활성화 | `ListingView`, `ChatView` |
| 채팅으로 장소·가격 협의 (현장 직거래만) | `ChatView` |
| 신뢰 지수 (기본 36.5, 후기 ±0.5, 사기 −5, 허위 신고자 −2) | `Store.changeTrust`, 규칙은 `js/config.js` |
| 한동대 메일 인증 | `js/auth.js` |

## 폴더 구조

```
index.html            화면 틀 (헤더, 아래 메뉴)
css/style.css         디자인 (맨 위 색 변수만 바꿔도 전체 색 변경)
js/config.js          설정: 로그인 방식, 신뢰 지수 규칙, 상태 목록, 거래 장소
js/catalog.js         과목·교수·교재 데이터 (자동 생성)
js/store.js           데이터 저장 (Firestore 또는 localStorage) + 예시 데이터
js/auth.js            한동대 메일 인증 (시연 모드 / Firebase 메일+비밀번호)
js/push.js            휴대폰 알림 (앱 열려 있을 때 + FCM 푸시)
firestore.rules       Firestore 보안 규칙 (콘솔에 붙여넣기)
push-worker/          무료 푸시 발송 서버 (Cloudflare Worker) 코드와 설치 방법
firebase.json         Firebase 에뮬레이터(내 컴퓨터 테스트) 설정
js/coverScan.js       표지 사진 글자 읽기(Tesseract.js) + 교재 목록과 비교
js/pwa.js             앱 설치 버튼, 서비스 워커 등록
sw.js                 오프라인 캐시 (서비스 워커)
manifest.webmanifest  앱 이름·아이콘·테마색
icons/                앱 아이콘
js/app.js             각 화면과 화면 이동
data/*.csv            hisnet 수업계획서에서 모은 교재 목록 원본
tools/csv_to_catalog.py   CSV → js/catalog.js 변환
```

## 자주 고칠 곳

- **교재 데이터 추가/수정:** `data/`에 CSV를 넣고 `tools/csv_to_catalog.py`의 `CSV_FILES`에 파일명 추가 → `python3 tools/csv_to_catalog.py` 실행.
  거래대상 열이 `Y`인 책만 판매 가능한 교재가 됩니다.
- **신뢰 지수 점수, 교재 상태 선택지, 거래 장소:** `js/config.js`
- **색·글꼴:** `css/style.css` 맨 위 `:root`

## 한동대 메일 인증 (Firebase)

`js/config.js`의 `AUTH_MODE`가 `"firebase"`이고, Taejin이 만든 Firebase 프로젝트(`handong-carrot`) 설정값이 들어 있습니다.

- **가입:** "처음이에요" → 한동대 메일 + 비밀번호(6자 이상) → 메일의 인증 링크를 한 번 누르기 → 앱으로 돌아오면 자동으로 학번·닉네임 입력 화면으로 넘어감
  - 인증 링크가 다른 브라우저 창에서 열려도 괜찮습니다. 앱이 4초마다, 그리고 앱으로 돌아올 때 인증 여부를 확인합니다. ("인증했어요" 버튼으로 바로 확인도 가능)
  - 그래서 **설치한 앱(PWA) 안에서 로그인이 끝납니다.** (예전 "메일 링크로 로그인" 방식은 링크가 새 창에서 열려 앱에서는 로그인이 안 됐음)
- **로그인:** 메일 + 비밀번호. 로그인 상태는 유지됩니다. "비밀번호를 잊었어요"로 재설정 메일을 받을 수 있습니다.
- `@handong.ac.kr`이 아닌 메일은 가입 전에 막고, 메일 인증을 안 한 계정은 앱을 쓸 수 없습니다.

Firebase 콘솔에서 확인할 것:
1. Authentication → 로그인 방법 → **이메일/비밀번호** 사용 설정 (이메일 링크 옵션은 꺼도 됩니다)
2. Authentication → 설정 → 승인된 도메인에 `localhost`, `davidkim070328.github.io`
3. 메일이 안 오면 스팸함 확인 (발신: noreply@handong-carrot.firebaseapp.com)

**시연 모드로 되돌리기:** `js/config.js`에서 `AUTH_MODE: "local"`로 바꾸면 됩니다.

웹용 `apiKey`는 원래 공개되는 값이라 코드에 있어도 괜찮습니다. 대신 승인된 도메인을 필요한 주소만 남겨 두세요.

## 실제 앱처럼: 데이터 공유(Firestore) + 푸시 알림 켜기

`js/config.js`의 `USE_FIRESTORE`를 `true`로 바꾸면 매물·채팅·찜·구해요·알림이 Firestore에 저장되어 **모든 휴대폰·컴퓨터가 같은 데이터**를 봅니다. 채팅은 실시간으로 오가고, 앱이 열려 있으면 새 알림이 휴대폰 알림으로 뜹니다. 모두 무료 요금제(Spark)로 됩니다.

### 1. Firestore 만들기 (Firebase 콘솔, 5분)
1. 왼쪽 메뉴 **Firestore Database → 데이터베이스 만들기**
2. 위치: **asia-northeast3 (서울)** → 다음 → **프로덕션 모드**로 시작
3. **규칙** 탭 → 내용을 모두 지우고 이 저장소의 `firestore.rules` 내용을 붙여넣기 → `관리자메일@handong.ac.kr`을 관리자(신고 처리 담당) 메일로 바꾸기 → **게시**
4. `js/config.js`: `USE_FIRESTORE: true`, 관리자 메일은 콘솔 규칙의 `isAdmin()` 목록에만 적으면 됩니다 (`ADMIN_EMAILS`는 비워 둬도 됨)

### 2. 앱이 꺼져 있어도 오는 푸시 (무료, 카드 불필요)
1. Firebase 콘솔 → ⚙️ 프로젝트 설정 → **클라우드 메시징** → 웹 푸시 인증서 → **키 쌍 생성** → 나온 키를 `js/config.js`의 `VAPID_KEY`에 넣기
2. `push-worker/README.md` 순서대로 Cloudflare Worker를 만들고, 나온 주소를 `js/config.js`의 `PUSH_WORKER_URL`에 넣기
3. 사이트(앱)에서 🔔 알림 화면 → **휴대폰 알림 켜기**

아이폰은 Safari에서 **공유 → 홈 화면에 추가**로 설치한 앱에서만 푸시를 받을 수 있습니다 (iOS 16.4 이상).

### 내 컴퓨터에서 Firestore 없이 시험 (개발용)
Firebase 에뮬레이터(`firebase emulators:start`)를 켜고, 브라우저 콘솔에서 `window.HC_EMULATOR = true`를 먼저 설정한 상태로 열면 실제 데이터베이스 대신 에뮬레이터를 씁니다.

## 한계 (시제품이라 일부러 단순화한 부분)

- `USE_FIRESTORE: false`(기본값)이면 데이터는 **각자 브라우저에만** 저장됩니다. 위 "실제 앱처럼" 단계를 마치면 공유됩니다.
- 신뢰 지수는 후기·신고 판정에 따라 앱(브라우저)이 직접 바꿉니다. 그래서 보안 규칙상 로그인한 학생은 다른 사람의 공개 프로필을 고칠 수 있습니다. 실제 서비스라면 이 계산을 서버로 옮겨야 합니다.
- 신고 판정은 관리자 화면에서 사람이 직접 누릅니다. (시연 모드에서는 누구나, 실제 모드에서는 Firestore 규칙의 관리자만)
- 채팅 메시지는 채팅방 문서 하나에 모입니다. 한 채팅방에 아주 많은 메시지(수천 개)가 쌓이면 Firestore 문서 크기 한도(1MB)에 걸릴 수 있습니다.
- 예시 판매자·매물은 가상 데이터입니다. 교재 목록은 2026-2 hisnet 수업계획서 기준 (AI컴퓨터전자공학부 + 수강 과목 일부).
