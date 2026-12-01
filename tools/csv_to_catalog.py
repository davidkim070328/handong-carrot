"""
hisnet 수업계획서 CSV → js/catalog.js 변환 스크립트

사용법 (handong-carrot 폴더에서):
    python3 tools/csv_to_catalog.py

- data/ 폴더의 CSV 두 개를 읽어서 과목·교수·교재 카탈로그를 만듭니다.
- 거래대상=Y 인 교재만 "거래 가능한 교재"로 등록합니다.
- 같은 책(서명에서 공백·대소문자 무시)이 여러 과목/교수에 쓰이면 하나의 교재로 묶습니다.
- 결과는 js/catalog.js 에 `const CATALOG = {...}` 형태로 저장됩니다.
  (JS 파일이라 index.html 을 더블클릭해도 바로 읽힙니다.)

새 학부 CSV를 추가하려면 CSV_FILES 목록에 경로를 추가하세요.
"""
import csv
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROJECT_DATA = ROOT.parent / "data"   # /mnt/project-files/data
LOCAL_DATA = ROOT / "data"            # handong-carrot/data (복사본)

CSV_FILES = [
    "교재목록_AI컴퓨터전자공학부_2026-2.csv",
    "수업계획서_교재목록_2026-2.csv",
    "교재목록_전체학부_2026-2.csv",
]

# 거래대상 열이 없는 CSV(예전 9과목 파일)에서 "구매할 책이 아님"을 판단하는 단어
NOT_A_BOOK_HINTS = ["구매 교재 없음", "특정 교재 지정 없음", "자체제작", "매뉴얼", "PPT", "강의 노트"]


def find_csv(name):
    for folder in (LOCAL_DATA, PROJECT_DATA):
        p = folder / name
        if p.exists():
            return p
    raise FileNotFoundError(name)


def book_key(title):
    """같은 책인지 판단하는 키: 공백·구두점 제거, 소문자"""
    return re.sub(r"[\s,.:()\-]", "", title).lower()


def is_tradable(row):
    if "거래대상" in row:
        return row["거래대상"].strip().upper() == "Y"
    title = row.get("서명", "").strip()
    note = row.get("비고", "")
    if not title:
        return False
    return not any(h in note or h in title for h in NOT_A_BOOK_HINTS)


def main():
    courses = {}   # code -> {code, name, dept, professors: [...]}
    books = {}     # key  -> {id, title, author, publisher, year, uses: [...]}
    seen_sections = set()

    for name in CSV_FILES:
        path = find_csv(name)
        with open(path, encoding="utf-8-sig") as f:
            rows = list(csv.DictReader(f))

        # 같은 과목·분반이 두 파일에 다 있으면 앞 파일(거래대상 열 있는 쪽)을 우선
        file_sections = set()
        for row in rows:
            code, section = row["과목코드"].strip(), row["분반"].strip()
            if (code, section) in seen_sections:
                continue
            file_sections.add((code, section))

            prof = row["담당교수"].strip()
            course = courses.setdefault(code, {
                "code": code,
                "name": row["과목명"].strip(),
                "dept": row["개설학부"].strip(),
                "professors": [],
            })
            if prof not in course["professors"]:
                course["professors"].append(prof)

            if not is_tradable(row):
                continue
            title = row["서명"].strip()
            key = book_key(title)
            book = books.setdefault(key, {
                "id": "b" + str(len(books) + 1),
                "title": title,
                "author": row.get("저자", "").strip(),
                "publisher": row.get("출판사", "").strip(),
                "year": row.get("출판년도", "").strip(),
                "uses": [],
            })
            use = {"course": code, "professor": prof, "type": row["교재구분"].strip()}
            if use not in book["uses"]:
                book["uses"].append(use)
        seen_sections |= file_sections

    catalog = {
        "semester": "2026-2",
        "source": "hisnet 수업계획서 (AI 활용 수집)",
        "courses": sorted(courses.values(), key=lambda c: c["name"]),
        "books": list(books.values()),
    }
    out = ROOT / "js" / "catalog.js"
    out.write_text(
        "// 자동 생성 파일입니다. 직접 고치지 말고 tools/csv_to_catalog.py 를 다시 실행하세요.\n"
        "const CATALOG = " + json.dumps(catalog, ensure_ascii=False, indent=1) + ";\n",
        encoding="utf-8",
    )
    print(f"과목 {len(courses)}개, 거래 가능한 교재 {len(books)}권 → {out}")


if __name__ == "__main__":
    main()
