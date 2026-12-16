"""트윗 말버릇 반복 검사.
같은 표현(ㅋㅋ, ㅠㅠ, 이왜진, 같은 시작어 등)이 상한을 넘으면 넘는 문장을 '고칠 대상'으로 고른다.
사용법:
  python -I scripts/check_repeat.py              # 요약
  python -I scripts/check_repeat.py --targets    # docs/rewrite_targets.json 에 고칠 대상(id → 이유) 저장
"""
import json, os, re, sys, random, collections
sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.join(os.path.dirname(__file__), "..")
DATA = os.path.join(ROOT, "src", "data")
words = json.load(open(os.path.join(DATA, "words.json"), encoding="utf-8"))["words"]
posts = {}
for d in range(1, 31):
    posts.update(json.load(open(os.path.join(DATA, "posts", f"day{d:02d}.json"), encoding="utf-8")))
N = len(posts)

# (이름, 정규식, 전체 상한)
RULES = [
    ("ㅋㅋ", r"ㅋㅋ", int(N * 0.20)),
    ("ㅠㅠ", r"[ㅠㅜ]{2}", int(N * 0.15)),
    ("이왜진", r"이왜진", 15),
    ("진심", r"진심", 30),
    ("ㄹㅇ", r"ㄹㅇ", 30),
    ("인생", r"인생", 25),
    ("~는중/중임", r"(는\s?중|중임)\s*[ㅋㅠ.!]*$", 60),
    ("맞음?", r"맞음\?", 15),
    ("월급", r"월급", 50),
    ("팀장", r"팀장", 60),
    ("통장", r"통장", 20),
    ("인정", r"인정", 15),
    ("말줄임", r"\.\.", int(N * 0.08)),
]
START_LIMIT = 40   # 같은 시작(앞 3글자, 영단어는 W로) 상한
BANNED = re.compile(
    r"씨발|시발|ㅅㅂ|ㅆㅂ|존나|ㅈㄴ|병신|ㅂㅅ|새끼|지랄|꺼져|닥쳐|좆|엿먹|등신|븅신|찐따|한심|노답|멍청|패드립|느금|애미|애비"
)
EMOJI = re.compile(r"[\U0001F300-\U0001FAFF☀-➿]")

def start_key(t):
    return re.sub(r"\*\*[^*]+\*\*", "W", t)[:3]

ids = sorted(posts)
random.Random(7).shuffle(ids)  # 어느 문장을 남길지 고르게
counts = collections.Counter()
starts = collections.Counter()
targets = collections.defaultdict(list)
for i in ids:
    t = posts[i]["tw"]
    for name, pat, limit in RULES:
        if re.search(pat, t):
            counts[name] += 1
            if counts[name] > limit:
                targets[i].append(f"'{name}' 과다")
    sk = start_key(t)
    starts[sk] += 1
    if starts[sk] > START_LIMIT:
        targets[i].append(f"시작 '{sk}' 과다")
    m = BANNED.search(t)
    if m:
        targets[i].append(f"금지어 '{m.group(0)}'")
    if EMOJI.search(t):
        targets[i].append("이모지")
    if re.search(r"[가-힣]{14,}", t.replace("**", "")):
        targets[i].append("띄어쓰기 없음")

print(f"전체 {N}개 중 고칠 대상 {len(targets)}개")
for name, pat, limit in RULES:
    print(f"  {name:10} {counts[name]:5} / 상한 {limit}")
top = starts.most_common(5)
print("  시작어 상위", top, f"(상한 {START_LIMIT})")
if "--targets" in sys.argv:
    out = os.path.join(ROOT, "docs", "rewrite_targets.json")
    json.dump({k: targets[k] for k in sorted(targets)}, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("저장:", out)
sys.exit(1 if targets else 0)
