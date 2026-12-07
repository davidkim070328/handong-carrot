// =====================================================================
// 표지 사진으로 교재 찾기
// ---------------------------------------------------------------------
// 1) Tesseract.js(무료 OCR)로 표지 사진의 글자를 브라우저 안에서 읽고
// 2) 수업계획서 교재 목록(CATALOG.books)과 비교해 비슷한 책을 고릅니다.
// 외부 AI 키는 필요 없습니다. 처음 한 번은 OCR 프로그램·언어 데이터(수 MB)를
// 인터넷에서 받아오느라 10~30초 걸릴 수 있어요.
// =====================================================================

const TESSERACT_URL = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";

// 어느 책에나 흔한 영어 단어는 비교에서 뺌
const STOP_WORDS = new Set(["the", "and", "for", "with", "from", "into", "edition", "introduction", "approach", "book"]);

const CoverScan = {
  // 이 점수(0~1)보다 낮으면 후보로 보여주지 않음
  MIN_SCORE: 0.45,
  // 1등보다 이만큼 이상 낮은 후보도 숨김 (헷갈리는 후보 줄이기)
  MAX_GAP: 0.2,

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
    const image = await prepareImage(file);
    const result = await Tesseract.recognize(image, "kor+eng", {
      logger: (m) => {
        if (m.status === "recognizing text") onProgress(m.progress);
      },
    });
    return result.data.text;
  },

  // 글자 → 비슷한 교재 후보 [{ book, score }] (점수 높은 순, 최대 limit개)
  findBooks(text, limit = 4) {
    const ocr = normalize(text);
    if (ocr.length < 2) return [];
    const ocrBigrams = bigrams(hangulOnly(text));
    const ocrWords = new Set(words(text));

    return CATALOG.books
      .map((book) => {
        // 제목 전체와 핵심 부분(괄호·쉼표 앞) 중 더 잘 맞는 쪽
        const titles = [book.title, book.title.split(/[(,:<]/)[0]].filter((t) => normalize(t).length >= 2);
        let best = 0;
        titles.forEach((title) => {
          // (가) 제목 한글의 두 글자 묶음이 사진 글자에 얼마나 들어 있나 — 한글 책
          //     (영어 알파벳 두 글자 묶음은 아무 글자에나 흔해서 쓰지 않음)
          const tb = bigrams(hangulOnly(title));
          const hits = countIn(tb, ocrBigrams);
          // (나) 제목의 영어 단어가 얼마나 들어 있나 — 영어 원서에 강함
          const tw = words(title).filter((w) => /^[a-z0-9]{3,}$/.test(w) && !STOP_WORDS.has(w));
          // 단어가 붙어서 읽혀도(예: "contemporarytopics") 찾을 수 있게 4글자 이상은 이어진 글자에서도 확인
          const wHits = tw.filter((w) => ocrWords.has(w) || (w.length >= 4 && ocr.includes(w))).length;
          // 맞은 개수가 적으면(짧은 제목) 우연히 맞았을 수 있어 덜 믿음
          // 예: "성경" 두 글자는 많은 표지에 들어 있으니 긴 제목이 다 맞은 것보다 낮게
          const s1 = tb.size ? (hits / tb.size) * trust(hits) : 0;
          const s2 = tw.length ? (wHits / tw.length) * trust(wHits * 2) : 0;
          best = Math.max(best, s1, s2);
        });
        // (다) 저자·출판사가 보이면 가산점
        // 저자 이름이 맞으면 단어마다 0.1, 출판사는 0.05 (최대 0.25)
        const nameHits = (s) => words(s || "").filter((w) => w.length >= 4 && !STOP_WORDS.has(w) && (ocrWords.has(w) || ocr.includes(w))).length;
        const extra = Math.min(0.25, nameHits(book.author) * 0.1 + Math.min(1, nameHits(book.publisher)) * 0.05);
        const score = Math.min(1, best + (best > 0.2 ? extra : 0));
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

function hangulOnly(s) {
  return s.replace(/[^가-힣]/g, "");
}

function words(s) {
  return s.toLowerCase().split(/[^0-9a-z가-힣]+/).filter(Boolean);
}

function bigrams(s) {
  const set = new Set();
  for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
  return set;
}


function countIn(a, b) {
  let hit = 0;
  a.forEach((x) => b.has(x) && hit++);
  return hit;
}

// 맞은 개수 → 믿음 정도 (1개 0.5, 2개 0.75, 4개 0.94, 6개 이상 거의 1)
function trust(n) {
  return 1 - Math.pow(0.5, n);
}

// 휴대폰 사진을 OCR 하기 좋게: 회전(EXIF) 바로잡기, 크기 줄이기, 흑백으로
async function prepareImage(file) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const MAX = 1400; // 너무 큰 사진은 오히려 글자를 못 읽음 (12MP 원본 → 실패)
    const ratio = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * ratio);
    canvas.height = Math.round(bmp.height * ratio);
    const ctx = canvas.getContext("2d");
    ctx.filter = "grayscale(1)";
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return canvas;
  } catch (e) {
    return file; // 오래된 브라우저면 원본 그대로
  }
}
