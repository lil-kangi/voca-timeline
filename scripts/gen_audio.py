"""Kokoro(af_heart)로 단어·예문 음성을 미리 만들어 public/audio/{w,s}/<id>.mp3 에 저장.
사용: python -I scripts/gen_audio.py <shard> <shards>   (이미 있는 파일은 건너뜀)"""
import sys, os, re, json, glob, io
import numpy as np, soundfile as sf, torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from audio_trim import trim, encode

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
shard, shards = int(sys.argv[1]), int(sys.argv[2])
torch.set_num_threads(int(os.environ.get('THREADS', '3')))

def clean(t):  # src/lib/tts.ts 의 clean 과 같은 규칙
    t = re.sub(r'\(=.*?\)', '', t)
    t = re.sub(r'\[.*?\]', ' ', t)
    t = re.sub(r'\(([^)\s]*)\)(?=\w)', r'\1', t)  # (re)pave -> repave
    t = re.sub(r'\(([^)]*)\)', r' \1 ', t)
    t = re.sub(r'[`~*]', '', t)
    return re.sub(r'\s+', ' ', t).strip()

# Kokoro 기본 발음이 토익 듣기에서 익숙한 발음과 다른 단어: 발음 기호를 직접 지정한다
# (exit: 기본은 '에그짓' → '엑싯')
PRON = {'exit': 'ˈɛksɪt', 'exits': 'ˈɛksɪts', 'exited': 'ˈɛksɪTᵻd', 'exiting': 'ˈɛksɪTɪŋ'}

def fix_pron(t):
    return re.sub(r"[A-Za-z]+", lambda m: f'[{m.group()}](/{PRON[m.group().lower()]}/)' if m.group().lower() in PRON else m.group(), t)

jobs = []
words = json.load(open(os.path.join(ROOT, 'src/data/words.json'), encoding='utf-8'))['words']
for w in words:
    jobs.append(('w', w['id'], clean(w['word'])))
for f in sorted(glob.glob(os.path.join(ROOT, 'src/data/posts/*.json'))):
    for pid, p in json.load(open(f, encoding='utf-8')).items():
        if p.get('en'):
            jobs.append(('s', pid, clean(p['en'])))
jobs = jobs[shard::shards]

from kokoro import KPipeline
pipe = KPipeline(lang_code='a', repo_id='hexgrad/Kokoro-82M')

def word_text(t):
    """단어 하나만 읽힐 때: Kokoro가 끝소리를 흘리는 경우가 있어 마침표로 끝맺는다.
    끝이 '쥐(ʤ)' 소리인 단어(arrange, judge…)는 그래도 끝소리가 안 들려서, 짧은 '이'를 붙인 발음 기호로 읽힌다(어레인쥐)."""
    if t.lower() in PRON:
        return fix_pron(t) + '.'
    head, _, last = t.rpartition(' ')
    ps, _ = pipe.g2p(last)
    if ps.endswith('ʤ'):
        return (head + ' ' if head else '') + f'[{last}](/{ps}ɪ/).'
    return t + '.'
done = 0
for kind, id_, text in jobs:
    out = os.path.join(ROOT, 'public/audio', kind, id_ + '.mp3')
    if os.path.exists(out) or not text:
        continue
    os.makedirs(os.path.dirname(out), exist_ok=True)
    text = word_text(text) if kind == 'w' else fix_pron(text)
    audio = np.concatenate([a.numpy() for _, _, a in pipe(text, voice='af_heart', speed=1.0)])
    open(out + '.tmp', 'wb').write(encode(trim(audio, 24000), 24000))
    os.replace(out + '.tmp', out)
    done += 1
    if done % 200 == 0:
        print(f'[{shard}] {done}', flush=True)
print(f'[{shard}] finished {done}/{len(jobs)}', flush=True)
