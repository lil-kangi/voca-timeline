"""트윗(tw)에 단어 뜻이 그대로 적혀 있는지(=2·3회차에서 정답 노출) 찾는다.
사용법: python -I scripts/check_leak.py [day ...]   (--list 로 전체 목록 출력)
"""
import json, os, re, sys
sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.join(os.path.dirname(__file__), "..", "src", "data")
words = json.load(open(os.path.join(ROOT, "words.json"), encoding="utf-8"))["words"]
args = [a for a in sys.argv[1:] if a.isdigit()]
days = [int(a) for a in args] or sorted({w["day"] for w in words})
SUFFIX = re.compile(r"(하다|되다|시키다|해지다|하는|하게|적인|적으로|스럽다|롭다|히|한|의|이다|다)$")
STOP = {"것", "수", "등", "일", "사람", "하다", "되다", "있다", "없다", "~", ""}

def stems(meaning):
    m = re.sub(r"(^|/\s*)(v|n|a|ad|adv|phr|prep|conj)\.\s*", " ", meaning)
    m = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", m)
    out = set()
    for tok in re.split(r"[,/·;~\s]+", m):
        tok = tok.strip(" .")
        if not re.search(r"[가-힣]", tok):
            continue
        s = SUFFIX.sub("", tok)
        if len(s) >= 2 and s not in STOP:
            out.add(s)
    return out

total = 0
hits = []
for d in days:
    posts = json.load(open(os.path.join(ROOT, "posts", f"day{d:02d}.json"), encoding="utf-8"))
    for w in [x for x in words if x["day"] == d]:
        p = posts.get(w["id"])
        if not p:
            continue
        total += 1
        tw = re.sub(r"\*\*[^*]+\*\*", " ", p["tw"])
        found = [s for s in stems(w["meaning"]) if s in tw]
        if found:
            hits.append((w["id"], w["word"], w["meaning"], found, p["tw"]))
print(f"검사 {total}개 중 뜻 노출 의심 {len(hits)}개")
if "--list" in sys.argv:
    for h in hits:
        print(" ", h[0], h[1], "|", h[3], "|", h[4].replace(chr(10), " / "))
