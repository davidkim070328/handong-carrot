# 무료 푸시 발송 서버 (Cloudflare Worker)

앱이 꺼져 있어도 휴대폰에 알림이 오게 해 주는 작은 서버입니다. Cloudflare 무료 요금제(하루 10만 회)로 충분하고, **카드 등록이 필요 없습니다.**
Firebase Blaze 요금제(서버 함수)를 쓰지 않으려고 이 방식을 씁니다.

## 동작
1. 앱이 Firestore에 알림을 저장 → 이 서버에 알림 번호만 보냄
2. 서버가 Firestore에서 그 알림을 직접 읽어 확인 (이미 보냈거나 5분 넘은 알림은 무시 → 스팸 불가)
3. 받는 사람의 기기 토큰을 찾아 Firebase Cloud Messaging(FCM)으로 푸시 발송

## 만들기 (대시보드에서 클릭만, 10분)

### ① Firebase 서비스 계정 키 받기
Firebase 콘솔 → ⚙️ 프로젝트 설정 → **서비스 계정** → **새 비공개 키 생성** → JSON 파일이 내려받아짐.
⚠️ 이 파일은 비밀번호와 같습니다. GitHub·카톡 등에 올리지 말고, 아래 ③에서 Cloudflare에만 붙여넣으세요.

### ② Worker 만들기
1. https://dash.cloudflare.com 무료 가입 (카드 불필요)
2. 왼쪽 **Workers & Pages** → **Create** → **Create Worker** → 이름 `handong-carrot-push` → **Deploy**
3. **Edit code** → 기존 코드를 모두 지우고 이 폴더의 `worker.js` 내용을 붙여넣기 → **Deploy**

### ③ 비밀값 넣기
Worker 화면 → **Settings** → **Variables and Secrets** → **Add**
- `SERVICE_ACCOUNT` (Type: **Secret**) — ①에서 받은 JSON 파일 내용을 **전부** 복사해 붙여넣기
- `ALLOWED_ORIGIN` (Type: Text) — `https://davidkim070328.github.io`

### ④ 앱에 주소 넣기
Worker 주소(예: `https://handong-carrot-push.아이디.workers.dev`)를 `js/config.js`의 `PUSH_WORKER_URL`에 넣고 GitHub에 올리면 끝.

주소를 브라우저로 열었을 때 "한동 당근 푸시 서버가 동작 중이에요."가 보이면 정상입니다.
