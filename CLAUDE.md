# 보카탐라 (voca-timeline)

X(트위터) 타임라인처럼 스크롤하며 토익 단어를 외우는 PWA. Vite + React + TypeScript, 서버 없음(진도는 localStorage).

- 운영 주소: https://voca-timeline.vercel.app (Vercel 프로젝트 `voca-timeline`)
- 저장소: https://github.com/lil-kangi/voca-timeline

## Git 규칙 (항상 지킬 것)

- **변경이 생길 때마다 알아서 커밋하고 푸시한다.** 사용자에게 따로 묻지 않는다.
  - 작업 단위(기능 하나, 버그 하나, 데이터 수정 하나)가 끝나면 아래 '검사'를 통과시킨 뒤 바로 커밋 → `git push`.
  - 브랜치는 `main` 하나만 쓴다.
- **커밋 메시지에 AI 공동 작성자(Co-Authored-By: Claude …)나 "Generated with Claude" 같은 AI 표기를 절대 넣지 않는다.** PR 본문도 마찬가지.
- 커밋 메시지는 한국어로, 무엇을 왜 바꿨는지 한 줄 요약 + 필요하면 본문.
- 비밀 파일(`.env*`, `.vercel/`), 빌드 결과물(`dist/`), 홍보 캡처(`promo/`), PDF는 커밋하지 않는다(`.gitignore`에 있음).
- 배포(`vercel deploy --prod`)는 사용자가 요청할 때만 한다.

## 검사 (커밋 전에 통과해야 함)

```bash
npx tsc -p tsconfig.json          # 타입 검사
npx vitest run                    # 테스트 (SRS, 진행 흐름, 퀴즈 출제 전수 검사)
python -I scripts/check_posts.py           # 트윗 데이터: 형식·길이·금지어
python -I scripts/check_repeat.py          # 말버릇 반복·이모지·띄어쓰기
python -I scripts/check_leak.py            # 트윗에 단어 뜻이 노출됐는지
npx vite build                    # 빌드
```

데이터(`src/data/posts/*.json`)를 바꾸지 않았으면 파이썬 검사 세 개는 건너뛰어도 된다.

## 구조

- `src/data/words.json` — 30 Day, 3,155단어 (`scripts/extract_words.py`로 PDF에서 추출)
- `src/data/posts/dayXX.json` — 단어별 트윗(`tw`), 예문(`en`/`ko`), 헷갈리는 단어(`cf`)
- `src/lib/store.ts` — 진도 저장소(하루 흐름 p1→p2→p3→quiz→done, 복습, 보스전)
- `src/lib/srs.ts` — 망각 곡선 복습 간격(1·3·7·14·30·60일)
- `src/components/` — X 스타일 화면(Home, Notifications, Search, Bookmarks, Profile, Boss 등)
- `docs/tone-guide.md` — 트윗 말투 가이드(자연스러운 트위터 말투 + 유머, 반복 상한, 금지어)
- `scripts/capture.mjs` — 아이폰 해상도 캡처(개발 서버 5199 포트 필요)

## 트윗 문장 규칙

- `docs/tone-guide.md`를 따른다. 처음 배포한 말투(자연스러운 문장, 정상 띄어쓰기, 유머)가 기준이다.
- 바꿀 땐 전체를 갈아엎지 말고, 반복되는 말버릇만 다른 표현으로 바꾼다. 이모지는 쓰지 않는다.
- 심한 욕설과 남을 비난·비하하는 말만 금지. '개좋음', '개피곤' 같은 가벼운 강조는 괜찮다.
- 트윗에 한국어 뜻을 직접 쓰지 않는다(2·3회차에서 뜻을 가리기 때문). 상황으로만 짐작되게.

## 크롬 확장앱(Claude in Chrome) 사용

- 크롬으로 사이트를 열거나 분석할 땐 `PROMPT.md`의 '5. 크롬 확장앱으로 분석할 때: 토큰 아끼는 프롬프트' 규칙을 그대로 따른다.
- 요점: docs/에 이미 있는 분석부터 확인, 스크린샷 최소화, 페이지 통째로 읽지 말고 JS로 필요한 것만 추출, browser_batch로 묶기, 결과는 docs/에 저장해 재사용.

## UI 원칙

- X(트위터) 모바일 앱과 최대한 같게. X에 없는 요소(임의 배지·칩·배너)는 만들지 않는다.
- 화면을 보여 줄 땐 목업 대신 실제 렌더링 캡처를 쓴다.
