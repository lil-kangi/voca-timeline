"""트윗(tw)에 단어 뜻이 그대로 적혀 있는지(=2·3회차에서 정답 노출) 찾는다.
뜻이 동사·형용사(~다)면 활용형도 잡는다: 뿌리다 → 뿌렸는데/뿌린/뿌려, 바르다 → 발라 등.
사용법: python -I scripts/check_leak.py [day ...]   (--list 로 전체 목록 출력)
"""
import json, os, re, sys
sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.join(os.path.dirname(__file__), "..", "src", "data")
words = json.load(open(os.path.join(ROOT, "words.json"), encoding="utf-8"))["words"]
args = [a for a in sys.argv[1:] if a.isdigit()]
days = [int(a) for a in args] or sorted({w["day"] for w in words})
SUFFIX = re.compile(r"(하다|되다|시키다|해지다|하는|하게|적인|적으로|스럽다|롭다|히|한|의|이다|다)$")
# 굵은 단어 뒤에 붙어도 뜻을 드러내지 않는 조사·어미
PARTICLE = {"에", "로", "으로", "가", "이", "을", "를", "은", "는", "의", "된", "되는", "인", "한", "할",
            "하면", "까지", "용", "적", "게", "히"}
STOP = {"것", "수", "등", "일", "사람", "하다", "되다", "있다", "없다", "~", ""}

# 한글 음절 분해/조립
def split(ch):
    c = ord(ch) - 0xAC00
    return c // 588, (c % 588) // 28, c % 28
def join(i, v, f=0):
    return chr(0xAC00 + i * 588 + v * 28 + f)
# 모음 축약: ㅣ→ㅕ, ㅗ→ㅘ, ㅜ→ㅝ, ㅡ→ㅓ/ㅏ, ㅚ→ㅙ, ㅟ→ㅝ
CONTRACT = {20: [6], 8: [9], 13: [14], 18: [4, 0], 11: [10], 16: [14]}
RIEUL = 8  # 받침 ㄹ
LIEUL_INIT = 5  # 초성 ㄹ

def verb_patterns(stem):
    """동사 어간(예: '뿌리')의 활용형을 잡는 정규식 조각들."""
    last = stem[-1]
    if not ("가" <= last <= "힣"):
        return [re.escape(stem)]
    i, v, f = split(last)
    head = re.escape(stem[:-1])
    pats = [re.escape(stem)]
    if f == 0:
        # 받침 붙는 활용: 뿌린/뿌릴/뿌림/뿌렸 등 (같은 초성·모음, 아무 받침)
        vs = [v] + CONTRACT.get(v, [])
        chars = "".join(join(i, vv, ff) for vv in vs for ff in range(28))
        pats.append(head + "[" + chars + "]")
        # 르 불규칙: 바르다 → 발라/발랐
        if i == LIEUL_INIT and v == 18 and len(stem) >= 2 and "가" <= stem[-2] <= "힣":
            pi, pv, pf = split(stem[-2])
            if pf == 0:
                pats.append(re.escape(stem[:-2] + join(pi, pv, RIEUL)) + "[라랐러렀]")
    return pats

def stems(meaning):
    m = re.sub(r"(^|/\s*)(v|n|a|ad|adv|phr|prep|conj)\.\s*", " ", meaning)
    m = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", m)
    out = {}
    for tok in re.split(r"[,/·;~\s]+", m):
        tok = tok.strip(" .")
        if not re.search(r"[가-힣]", tok):
            continue
        s = SUFFIX.sub("", tok)
        if len(s) < 2 or s in STOP:
            continue
        # 순수 '~다' 동사/형용사(하다·되다 등 접미 제외)면 활용형까지
        if tok.endswith("다") and tok[:-1] == s:
            out[s] = verb_patterns(s)
        else:
            out[s] = [re.escape(s)]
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
        found = []
        for s, pats in stems(w["meaning"]).items():
            for pat in pats:
                mt = re.search(pat, tw)
                if mt:
                    found.append(mt.group(0))
                    break
        # 굵은 단어 바로 뒤에 뜻의 끝부분이 붙은 경우: **shovel** 질 → 삽질
        for s in stems(w["meaning"]):
            for k in range(1, len(s)):
                if s[k:] in PARTICLE:
                    continue
                if re.search(r"\*\*\s?" + re.escape(s[k:]) + r"(?![가-힣])|\*\*\s?" + re.escape(s[k:]) + r"(했|하|해|한|할|함)", p["tw"]):
                    found.append("**단어** " + s[k:])
        if found:
            hits.append((w["id"], w["word"], w["meaning"], found, p["tw"]))
print(f"검사 {total}개 중 뜻 노출 의심 {len(hits)}개")
if "--list" in sys.argv:
    for h in hits:
        print(" ", h[0], h[1], "|", h[2], "|", h[3], "|", h[4].replace(chr(10), " / "))
sys.exit(1 if hits else 0)
