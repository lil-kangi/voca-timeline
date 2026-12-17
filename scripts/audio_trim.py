"""녹음 앞뒤 무음을 잘라 mp3로 저장. gen_audio.py가 import 해서 쓰고, 단독 실행하면 public/audio 전체를 한 번 다듬는다."""
import io, os, sys, glob
import numpy as np, soundfile as sf

LEAD, TAIL, THR = 0.02, 0.12, 0.01  # 남길 앞 무음(초), 뒤 무음(초), 소리로 볼 진폭

def trim(audio, sr):
    idx = np.where(np.abs(audio) > THR)[0]
    if len(idx) == 0:
        return audio
    a = audio[max(0, idx[0] - int(LEAD * sr)): idx[-1] + int(TAIL * sr)].copy()
    f = min(len(a), int(0.005 * sr))  # 잘린 곳 딸깍 소리 방지
    a[:f] *= np.linspace(0, 1, f)
    return a

def encode(audio, sr):
    buf = io.BytesIO()
    sf.write(buf, audio, sr, format='MP3', bitrate_mode='VARIABLE', compression_level=0.6)
    return buf.getvalue()

if __name__ == '__main__':
    root = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public/audio')
    files = sorted(glob.glob(os.path.join(root, '*', '*.mp3')))
    for i, f in enumerate(files):
        a, sr = sf.read(f)
        if a.ndim > 1:
            a = a.mean(1)
        open(f + '.tmp', 'wb').write(encode(trim(a, sr), sr))
        os.replace(f + '.tmp', f)
        if i % 1000 == 0:
            print(i, len(files), flush=True)
    print('done', len(files))
