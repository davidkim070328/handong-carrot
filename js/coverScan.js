// =====================================================================
// 표지 사진으로 교재 찾기
// ---------------------------------------------------------------------
// 1) Tesseract.js(무료 OCR)로 표지 사진의 글자를 브라우저 안에서 읽고
// 2) 수업계획서 교재 목록(CATALOG.books)과 비교해 비슷한 책을 고릅니다.
// 외부 AI 키는 필요 없습니다. 처음 한 번은 OCR 프로그램·언어 데이터(수 MB)를
// 인터넷에서 받아오느라 10~30초 걸릴 수 있어요.
// =====================================================================

const TESSERACT_URL = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";

const CoverScan = {
  // 이 점수(0~1)보다 낮으면 후보로 보여주지 않음
  MIN_SCORE: 0.5,
  // 1등보다 이만큼 이상 낮은 후보도 숨김 (헷갈리는 후보 줄이기)
  MAX_GAP: 0.25,

  loadTesseract() {
    if (window.Tesseract) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = TESSERACT_URL;
      s.onload = resolve;
      s.onerror = () => reject(new Error("OCR 프로그램을 불러오지 못했어요. 인터넷 연결을 확인해 주세요."));
      document.head.appendChild(s);
    });
  },

  // 사진 → 글자. onProgress(0~1)로 진행률을 알려줌
  async readText(file, onProgress = () => {}) {
    await this.loadTesseract();
    const result = await Tesseract.recognize(file, "kor+eng", {
      logger: (m) => {
        if (m.status === "recognizing text") onProgress(m.progress);
      },
    });
    return result.data.text;
  },

  // 글자 → 비슷한 교재 후보 [{ book, score }] (점수 높은 순, 최대 limit개)
  findBooks(text, limit = 3) {
    const ocr = normalize(text);
    if (ocr.length < 2) return [];
    const ocrBigrams = bigrams(ocr);
    const ocrWords = new Set(words(text));

    return CATALOG.books
      .map((book) => {
        // 제목에서 핵심 부분만 (괄호·쉼표 뒤 부가 설명 제외)
        const mainTitle = book.title.split(/[(,:<]/)[0] || book.title;
        // (가) 제목의 두 글자 묶음이 사진 글자에 얼마나 들어 있나 — 한글에 강함
        const titleScore = containment(bigrams(normalize(mainTitle)), ocrBigrams);
        // (나) 제목의 영어 단어가 얼마나 들어 있나 — 영어 원서에 강함
        const titleWords = words(mainTitle).filter((w) => /^[a-z0-9]{3,}$/.test(w));
        const wordScore = titleWords.length
          ? titleWords.filter((w) => ocrWords.has(w)).length / titleWords.length
          : 0;
        // (다) 저자·출판사가 보이면 약간 가산점
        const extra = [book.author, book.publisher]
          .flatMap((s) => words(s || ""))
          .filter((w) => w.length >= 3)
          .some((w) => ocrWords.has(w)) ? 0.1 : 0;
        const score = Math.min(1, Math.max(titleScore, wordScore) + extra);
        return { book, score };
      })
      .filter((x) => x.score >= this.MIN_SCORE)
      .sort((a, b) => b.score - a.score)
      .filter((x, i, list) => x.score >= list[0].score - this.MAX_GAP)
      .slice(0, limit);
  },
};

// 비교용으로 글자 정리: 소문자, 한글·영문·숫자만 남기고 공백 제거
function normalize(s) {
  return s.toLowerCase().replace(/[^0-9a-z가-힣]/g, "");
}

function words(s) {
  return s.toLowerCase().split(/[^0-9a-z가-힣]+/).filter(Boolean);
}

function bigrams(s) {
  const set = new Set();
  for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
  return set;
}

// a의 원소 중 b에 들어 있는 비율
function containment(a, b) {
  if (!a.size) return 0;
  let hit = 0;
  a.forEach((x) => b.has(x) && hit++);
  return hit / a.size;
}
