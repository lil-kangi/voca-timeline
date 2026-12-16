"""ETS 토익 기출 보카 PDF -> src/data/words.json

사용법:
  python -I scripts/extract_words.py <pdf경로> <비밀번호> [출력경로]

각 Day의 단어장 페이지(<DAY n> 헤더가 있는 페이지)에서
'번호 | 단어 | 뜻' 열 묶음을 좌표로 찾아낸다. 왼쪽 묶음 = 필수 어휘(core),
오른쪽 묶음 = 토익 만점 완성(extra). DAY TEST 페이지의 최대 번호와 개수를 대조한다.
"""
import json
import re
import sys
from collections import Counter

import pymupdf

DAY_RE = re.compile(r"<DAY ?(\d+)>\s*(.*)")
POS_RE = re.compile(r"^(v|n|a|ad|adv|phr|prep|conj)\.\s*")


def page_lines(page):
    out = []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            text = "".join(s["text"] for s in l["spans"]).strip()
            if not text:
                continue
            x0, y0, x1, y1 = l["bbox"]
            out.append({"x": x0, "x1": x1, "y": (y0 + y1) / 2, "t": text, "size": l["spans"][0]["size"]})
    return out


def cluster(values, gap):
    values = sorted(values)
    groups = [[values[0]]]
    for v in values[1:]:
        if v - groups[-1][-1] > gap:
            groups.append([v])
        else:
            groups[-1].append(v)
    return groups


def parse_word_page(page):
    lines = page_lines(page)
    sizes = Counter(round(l["size"], 1) for l in lines)
    body = sizes.most_common(1)[0][0]
    header = None
    for l in lines:
        m = DAY_RE.search(l["t"])
        if m:
            header = (int(m.group(1)), m.group(2).strip())
    # 본문 크기보다 확연히 큰 줄(헤더) 제거
    lines = [l for l in lines if l["size"] < body * 1.4 and not DAY_RE.search(l["t"])]
    nums = [l for l in lines if re.fullmatch(r"\d{1,3}", l["t"])]
    col_groups = cluster([n["x1"] for n in nums], 60)
    cols = []
    for g in col_groups:
        lo, hi = min(g) - 1, max(g) + 1
        cols.append({"anchors": sorted([n for n in nums if lo <= n["x1"] <= hi], key=lambda n: n["y"]), "right": hi})
    cols.sort(key=lambda c: c["right"])
    others = [l for l in lines if l not in nums]
    results = []
    for ci, col in enumerate(cols):
        left = col["right"]
        right = cols[ci + 1]["anchors"][0]["x"] - 1 if ci + 1 < len(cols) else 10_000
        band = [l for l in others if left < l["x"] < right]
        # 단어 열 x: 번호 바로 오른쪽에서 가장 흔한 x
        wx = Counter(round(l["x"]) for l in band if l["x"] - left < 25).most_common(1)[0][0]
        words = [l for l in band if abs(l["x"] - wx) <= 3]
        means = [l for l in band if l["x"] - wx > 20]
        items = []
        for a in col["anchors"]:
            w = min(words, key=lambda l: abs(l["y"] - a["y"]))
            if abs(w["y"] - a["y"]) > 4:
                raise ValueError(f"word not found for #{a['t']} on page {page.number}")
            word, mean = w["t"], []
            hm = re.search(r"[가-힣~(]", word[1:])
            if hm and re.search(r"[가-힣]", word):  # 단어와 뜻이 한 줄로 붙은 경우
                cut = hm.start() + 1
                word, mean = word[:cut].strip(), [(a["y"], word[cut:].strip())]
            items.append({"no": int(a["t"]), "word": word, "y": a["y"], "mean": mean})
        for m in means:
            near = min(items, key=lambda it: abs(it["y"] - m["y"]))
            near["mean"].append((m["y"], m["t"]))
        results.append(items)
    return header, results


def clean_word(w):
    w = w.replace("`", "").strip()
    return re.sub(r"\s+", " ", w)


def split_pos(meaning_lines):
    """'v. 쌓다 n. 더미' -> pos ['v','n'], meaning 원문 유지"""
    text = " / ".join(t for _, t in sorted(meaning_lines))
    pos = re.findall(r"(?:^|[\s/])(v|n|a|ad|adv|phr|prep|conj)\.", text)
    return list(dict.fromkeys(pos)), re.sub(r"\s+", " ", text).strip()


def test_max(doc, start, end):
    mx = 0
    for p in range(start, end):
        for l in page_lines(doc[p]):
            if re.fullmatch(r"\d{1,3}", l["t"]):
                mx = max(mx, int(l["t"]))
            m = re.match(r"^(\d{1,3})\s", l["t"])
            if m:
                mx = max(mx, int(m.group(1)))
    return mx


def main():
    pdf, pw = sys.argv[1], sys.argv[2]
    out = sys.argv[3] if len(sys.argv) > 3 else "src/data/words.json"
    doc = pymupdf.open(pdf)
    if doc.needs_pass and not doc.authenticate(pw):
        sys.exit("비밀번호가 틀립니다")
    day_pages = []
    for i in range(doc.page_count):
        m = DAY_RE.search(doc[i].get_text())
        if m:
            day_pages.append(i)
    days, words, problems = [], [], []
    for k, p in enumerate(day_pages):
        header, cols = parse_word_page(doc[p])
        day, title = header
        nxt = day_pages[k + 1] if k + 1 < len(day_pages) else doc.page_count
        tmax = test_max(doc, p + 1, nxt)
        tiers = ["core", "extra"]
        count = 0
        for ci, items in enumerate(cols):
            exp = list(range(1, len(items) + 1))
            if [it["no"] for it in items] != exp:
                problems.append(f"Day{day} col{ci}: 번호 불연속 {[it['no'] for it in items]}")
            for it in items:
                pos, meaning = split_pos(it["mean"])
                if not meaning:
                    problems.append(f"Day{day} {it['word']}: 뜻 없음")
                count += 1
                words.append({
                    "id": f"d{day:02d}-{tiers[min(ci,1)][0]}{it['no']:02d}",
                    "day": day,
                    "tier": tiers[min(ci, 1)],
                    "no": it["no"],
                    "word": clean_word(it["word"]),
                    "pos": pos,
                    "meaning": meaning,
                })
        if tmax and tmax < count - 2:  # TEST는 몇 개를 생략하거나 빈칸을 두기도 함 → 참고용
            problems.append(f"Day{day}: 추출 {count}개 vs TEST {tmax}개 (확인 필요)")
        days.append({"day": day, "title": title, "count": count, "test": tmax})
        print(f"Day {day:2d} {title:<24} core/extra={[len(c) for c in cols]} total={count} test={tmax}")
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"days": days, "words": words}, f, ensure_ascii=False, indent=1)
    print(f"\n총 {len(words)}단어 -> {out}")
    if problems:
        print("\n문제:")
        for p in problems:
            print(" -", p)


if __name__ == "__main__":
    main()
