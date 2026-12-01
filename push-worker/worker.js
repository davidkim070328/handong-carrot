// =====================================================================
// 한동 당근 푸시 발송 서버 (Cloudflare Worker, 무료)
// ---------------------------------------------------------------------
// 앱이 Firestore 에 알림(notifications/{id})을 저장한 뒤 이 서버에 { id } 를 보내면
//   1) Firestore 에서 그 알림을 직접 읽어 진짜인지 확인하고
//      (이미 보냈거나 5분보다 오래된 알림은 무시 → 아무나 스팸을 보낼 수 없음)
//   2) 받는 사람의 기기 토큰(profiles/{email}.fcmTokens)을 찾아
//   3) Firebase Cloud Messaging(FCM)으로 휴대폰에 푸시를 보냅니다.
//
// 필요한 설정 (Cloudflare 대시보드 > Worker > Settings > Variables and Secrets)
//   SERVICE_ACCOUNT : Firebase 서비스 계정 키 JSON 파일 내용 전체 (Secret 으로 저장)
//   ALLOWED_ORIGIN  : https://davidkim070328.github.io  (이 사이트에서 온 요청만 받음)
// =====================================================================

const MAX_AGE_MS = 5 * 60 * 1000; // 5분 넘은 알림은 보내지 않음

export default {
  async fetch(request, env) {
    const cors = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST") return new Response("한동 당근 푸시 서버가 동작 중이에요.", { headers: cors });

    try {
      const { id } = await request.json();
      if (!/^N[0-9a-z]+$/.test(id || "")) return json({ error: "잘못된 알림 번호" }, 400, cors);
      const result = await sendPushFor(id, env);
      return json(result, 200, cors);
    } catch (e) {
      return json({ error: e.message }, 500, cors);
    }
  },
};

async function sendPushFor(id, env) {
  const sa = JSON.parse(env.SERVICE_ACCOUNT);
  const token = await getAccessToken(sa);
  const db = `https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents`;
  const auth = { Authorization: `Bearer ${token}` };

  // 1) 알림 읽기
  const res = await fetch(`${db}/notifications/${id}`, { headers: auth });
  if (res.status === 404) return { skipped: "없는 알림" };
  if (!res.ok) throw new Error("알림 읽기 실패 " + res.status);
  const doc = await res.json();
  const n = fromFirestore(doc.fields);
  if (n.pushed) return { skipped: "이미 보냄" };
  if (Date.now() - Number(n.at) > MAX_AGE_MS) return { skipped: "오래된 알림" };

  // 보냈다고 먼저 표시 (동시에 두 번 요청이 와도 한 번만 보내지도록 updateTime 조건)
  const mark = await fetch(
    `${db}/notifications/${id}?updateMask.fieldPaths=pushed&currentDocument.updateTime=${encodeURIComponent(doc.updateTime)}`,
    { method: "PATCH", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ fields: { pushed: { booleanValue: true } } }) }
  );
  if (!mark.ok) return { skipped: "다른 요청이 이미 처리 중" };

  // 2) 받는 사람 기기 토큰
  const pRes = await fetch(`${db}/profiles/${encodeURIComponent(n.to)}`, { headers: auth });
  if (!pRes.ok) return { skipped: "받는 사람 기기 없음" };
  const tokens = fromFirestore((await pRes.json()).fields).fcmTokens || [];
  if (!tokens.length) return { skipped: "받는 사람 기기 없음" };

  // 3) 기기마다 푸시 보내기
  const results = await Promise.all(
    tokens.map((t) =>
      fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
        method: "POST",
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({
          message: {
            token: t,
            data: { id, title: "한동 당근", body: String(n.text || ""), link: String(n.link || "#/alerts") },
            webpush: { headers: { Urgency: "high", TTL: "86400" } },
          },
        }),
      }).then((r) => r.status)
    )
  );
  return { sent: results.filter((s) => s === 200).length, total: tokens.length };
}

// ---------------------------------------------------------------------
// Google 접근 토큰 (서비스 계정 키로 JWT 서명 → OAuth 토큰 교환). 50분 동안 재사용
// ---------------------------------------------------------------------
let cached = null;

async function getAccessToken(sa) {
  if (cached && cached.exp > Date.now()) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const claim = {
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  };
  const unsigned = b64url(JSON.stringify(header)) + "." + b64url(JSON.stringify(claim));
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToBytes(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const jwt = unsigned + "." + b64url(new Uint8Array(sig));

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=" + jwt,
  });
  if (!res.ok) throw new Error("Google 인증 실패 " + res.status);
  const { access_token } = await res.json();
  cached = { token: access_token, exp: Date.now() + 50 * 60 * 1000 };
  return access_token;
}

// ---------------------------------------------------------------------
// 작은 도우미들
// ---------------------------------------------------------------------
function b64url(input) {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToBytes(pem) {
  const b64 = pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

// Firestore REST 형식({ to: { stringValue: "..." } }) → 보통 객체
function fromFirestore(fields = {}) {
  const val = (v) => {
    if ("stringValue" in v) return v.stringValue;
    if ("integerValue" in v) return Number(v.integerValue);
    if ("doubleValue" in v) return v.doubleValue;
    if ("booleanValue" in v) return v.booleanValue;
    if ("nullValue" in v) return null;
    if ("arrayValue" in v) return (v.arrayValue.values || []).map(val);
    if ("mapValue" in v) return fromFirestore(v.mapValue.fields);
    return undefined;
  };
  const out = {};
  for (const k in fields) out[k] = val(fields[k]);
  return out;
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers: { ...headers, "Content-Type": "application/json" } });
}
