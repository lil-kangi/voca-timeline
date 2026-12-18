"""Day별 발음 묶음 만들기: public/audio/{w,s}/<id>.mp3 → public/audio/pack/dXX.bin
형식: [헤더 길이 4바이트(LE)] [헤더 JSON {"w/d01-c01": [시작, 길이], ...}] [mp3 바이트들]
Day 하나 공부할 때 요청 1건으로 끝내려고 묶는다 (Vercel CDN 요청 한도 절약).
사용: python -I scripts/pack_audio.py"""
import os, json, glob, struct, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, 'public', 'audio')
out_dir = os.path.join(A, 'pack')
os.makedirs(out_dir, exist_ok=True)

by_day = collections.defaultdict(list)
for kind in ('w', 's'):
    for f in sorted(glob.glob(os.path.join(A, kind, '*.mp3'))):
        cid = os.path.basename(f)[:-4]          # d01-c01
        by_day[int(cid[1:3])].append((f'{kind}/{cid}', f))

total = 0
for day, items in sorted(by_day.items()):
    idx, chunks, pos = {}, [], 0
    for key, f in items:
        b = open(f, 'rb').read()
        idx[key] = [pos, len(b)]
        chunks.append(b)
        pos += len(b)
    head = json.dumps(idx, separators=(',', ':')).encode()
    path = os.path.join(out_dir, f'd{day:02d}.bin')
    with open(path, 'wb') as o:
        o.write(struct.pack('<I', len(head)))
        o.write(head)
        for c in chunks:
            o.write(c)
    total += os.path.getsize(path)
print(f'{len(by_day)} days, {total / 1e6:.1f} MB')
