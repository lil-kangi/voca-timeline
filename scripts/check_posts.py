"""src/data/posts/dayXX.json 검증
사용법: python -I scripts/check_posts.py [day ...]   (생략 시 전체)
"""
import json
import os
import re
import sys

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.join(os.path.dirname(__file__), "..", "src", "data")
words = json.load(open(os.path.join(ROOT, "words.json"), encoding="utf-8"))["words"]
days = [int(a) for a in sys.argv[1:] if a.isdigit()] or sorted({w["day"] for w in words})
# 욕설·비하·혐오 금지어 (docs/tone-guide.md)
BANNED = re.compile(
    r"씨발|시발|ㅅㅂ|ㅆㅂ|존나|ㅈㄴ|병신|ㅂㅅ|새끼|지랄|꺼져|닥쳐|좆|엿먹|등신|븅신|찐따|한심|노답|멍청|패드립|느금|애미|애비"
)
# 자주 틀리는 맞춤법 (됐 -> 됫/됬)
TYPO = re.compile(r"됫|됬")
STYLE = "--style" in sys.argv  # 말투 유형(st) 배정까지 검사
days = [d for d in days]
bad = 0
for day in days:
    path = os.path.join(ROOT, "posts", f"day{day:02d}.json")
    ids = [w["id"] for w in words if w["day"] == day]
    if not os.path.exists(path):
        print(f"Day {day}: 파일 없음")
        bad += 1
        continue
    try:
        posts = json.load(open(path, encoding="utf-8"))
    except Exception as e:  # noqa: BLE001
        print(f"Day {day}: JSON 오류 {e}")
        bad += 1
        continue
    errs = []
    missing = [i for i in ids if i not in posts]
    extra = [k for k in posts if k not in ids]
    if missing:
        errs.append(f"누락 {len(missing)}개: {missing[:8]}")
    if extra:
        errs.append(f"모르는 id {extra[:5]}")
    for i in ids:
        p = posts.get(i)
        if not p:
            continue
        for key in ("en", "ko", "tw"):
            if not isinstance(p.get(key), str) or not p[key].strip():
                errs.append(f"{i}: {key} 비어 있음")
        if "**" not in p.get("en", "") or p.get("en", "").count("**") != 2:
            errs.append(f"{i}: en에 **강조** 1개 필요 -> {p.get('en')}")
        if p.get("tw", "").count("**") != 2:
            errs.append(f"{i}: tw에 **강조** 1개 필요 -> {p.get('tw')}")
        if re.search(r"[가-힣]", p.get("en", "")):
            errs.append(f"{i}: en에 한글 포함")
        if "cf" in p and not isinstance(p["cf"], str):
            errs.append(f"{i}: cf는 문자열")
        tw = p.get("tw", "")
        plain = tw.replace("**", "").replace(chr(10), "")
        if len(plain) > 90:
            errs.append(f"{i}: tw 90자 초과({len(plain)})")
        if tw.count(chr(10)) > 2:
            errs.append(f"{i}: tw 줄바꿈 3번 이상")
        m = BANNED.search(tw)
        if m:
            errs.append(f"{i}: 금지어 '{m.group(0)}' -> {tw}")
        for key in ("tw", "ko"):
            t = TYPO.search(p.get(key, ""))
            if t:
                errs.append(f"{i}: 맞춤법 '{t.group(0)}' -> '됐' ({key}) -> {p.get(key)}")
        if STYLE:
            want = ids.index(i) % 12 + 1
            if p.get("st") != want:
                errs.append(f"{i}: st={p.get('st')} (이 단어는 {want}번 유형이어야 함)")
    print(f"Day {day}: {len(ids)}단어, 오류 {len(errs)}")
    for e in errs[:15]:
        print("   ", e)
    bad += bool(errs)
sys.exit(1 if bad else 0)
