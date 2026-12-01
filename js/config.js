// =====================================================================
// 한동 당근 설정 파일 — 여기만 바꾸면 동작 방식이 바뀝니다.
// =====================================================================

const CONFIG = {
  // 로그인 방식
  //  "firebase" : 실제 @handong.ac.kr 메일로 로그인 링크를 보냅니다. (로컬 서버나 배포 주소로 열어야 함)
  //  "local"    : 시연용. 인증 메일 대신 화면에 6자리 코드를 보여줍니다. (서버·인터넷 필요 없음)
  // 시연 모드로 되돌리려면 아래를 "local" 로 바꾸기만 하면 됩니다.
  // ※ index.html 을 더블클릭(file://)으로 열면 Firebase가 동작할 수 없어서 자동으로 시연 모드가 됩니다.
  AUTH_MODE: "firebase",

  // Firebase 콘솔 > 프로젝트 설정 > 내 앱(웹)의 설정값
  // (웹용 apiKey는 공개돼도 되는 값입니다. 대신 Authentication > 설정 > 승인된 도메인을 꼭 관리하세요.)
  // Authentication > 로그인 방법 > "이메일/비밀번호"의 "이메일 링크(비밀번호 없는 로그인)"가 켜져 있어야 합니다.
  firebase: {
    apiKey: "AIzaSyALSMv3VoImUI7cXs2VN9Qa-5yE_glRVKo",
    authDomain: "handong-carrot.firebaseapp.com",
    projectId: "handong-carrot",
    storageBucket: "handong-carrot.firebasestorage.app",
    messagingSenderId: "949804557688",
    appId: "1:949804557688:web:684bd994794d569310548d",
    measurementId: "G-EPR5FT4MBB",
  },

  // 데이터 저장 위치
  //  true  : Firestore (모든 기기·사용자가 같은 매물·채팅을 봄, 실제 서비스)
  //  false : 각자 브라우저에만 저장 (Firestore 를 아직 안 만들었을 때)
  // Firebase 로그인(AUTH_MODE: "firebase")일 때만 의미가 있어요.
  USE_FIRESTORE: true,

  // 푸시 알림용 웹 푸시 인증서 키 (Firebase 콘솔 > 프로젝트 설정 > 클라우드 메시징 > 웹 푸시 인증서)
  VAPID_KEY: "BK11kw0LFbpQdXMKZAXMjOMIiY6IwB8ffCf4F2BZfH-H4sJP2urJB-05UbeGPag1oyI0sFroirWCJx7_-Sy0ntM",

  // 앱이 꺼져 있어도 푸시를 보내 주는 서버 주소 (Cloudflare Worker, push-worker/ 폴더 참고)
  // 비워 두면 앱이 열려 있을 때만 알림이 뜹니다.
  PUSH_WORKER_URL: "",

  // 관리자는 Firebase 콘솔의 Firestore 규칙(isAdmin 목록)으로 정해져요. 여기는 비워 둬도 됩니다.
  // (공개 저장소라 실제 메일을 적지 않는 것을 권장)
  ADMIN_EMAILS: [],

  // 학교 메일 도메인 (이 주소로 끝나는 메일만 가입 가능)
  EMAIL_DOMAIN: "@handong.ac.kr",

  // 신뢰 지수 규칙 (당근 매너온도와 비슷하게)
  TRUST: {
    START: 36.5,          // 가입 시 기본값
    GOOD_REVIEW: +0.5,    // 거래 후기 "좋았어요"
    BAD_REVIEW: -0.5,     // 거래 후기 "별로예요"
    FRAUD_CONFIRMED: -5,  // 사기 신고가 사실로 확인됨 → 신고당한 사람
    FALSE_REPORT: -2,     // 허위 신고로 판정됨 → 신고한 사람
    MIN: 0,
    MAX: 99,
  },

  // 교재 상태 선택지
  CONDITIONS: ["새 책 수준", "거의 새것", "필기 약간", "필기 많음", "손상 있음"],
  // 적정가 추천: 새 책 정가 × 상태별 비율 (교재 상태 이름과 똑같이 맞춰 주세요)
  PRICE_RATIO: {
    "새 책 수준": 0.7,
    "거의 새것": 0.6,
    "필기 약간": 0.5,
    "필기 많음": 0.4,
    "손상 있음": 0.3,
  },
  // 판매완료 거래가 이 개수만큼 쌓이면 추천가를 100% 실제 거래가로 계산
  // (그 전에는 정가 기준 값과 실제 거래가를 개수에 비례해 섞음)
  PRICE_FULL_TRUST_COUNT: 5,

  // 학기말 "팔 책 정리" 알림을 띄우는 기간 (월-일)
  SELL_SEASONS: [
    { from: "05-25", to: "06-30" }, // 1학기 종강 즈음
    { from: "11-20", to: "12-31" }, // 2학기 종강 즈음
  ],

  // 일반 물품 상태 선택지
  ITEM_CONDITIONS: ["새것", "거의 새것", "사용감 있음", "고장·손상 있음"],

  // 채팅에서 바로 고를 수 있는 교내 거래 장소
  MEET_PLACES: ["학생회관 앞", "뉴턴홀 로비", "오석관 1층", "현동홀 앞", "도서관 입구"],

  // 가격 입력 범위 (원)
  PRICE_MAX: 1000000,
};
