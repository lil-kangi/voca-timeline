# 보카탐라 (voca-timeline)

X(트위터) 타임라인처럼 스크롤하며 토익 단어를 외우는 PWA. Vite + React + TypeScript, 서버 없음(진도는 localStorage).

- 운영 주소: https://voca-timeline.vercel.app (Vercel 프로젝트 `voca-timeline`)
- 저장소: https://github.com/lil-kangi/voca-timeline

## Git 규칙 (항상 지킬 것)

- **`main`에 push하면 Vercel이 곧바로 운영(voca-timeline.vercel.app)에 배포한다.** push = 운영 배포.
- **커밋은 알아서, push는 허락받고.**
  - 작업 단위(기능 하나, 버그 하나, 데이터 수정 하나)가 끝나면 아래 '검사'를 통과시킨 뒤 커밋까지 한다.
  - push하기 전에 무엇이 바뀌고 무엇이 좋아지는지(위험도 함께) 설명하고, 사용자가 허락하면 `git push`.
  - 운영에 올리기 전에 확인하고 싶으면 미리보기 배포: `vercel deploy --archive=tgz --yes` (파일이 많아 tgz 필요, 운영에 영향 없음).
- **시연(테스트 주소)** — 수정할 때마다 운영 push를 묻기 전에 테스트 주소에 먼저 올리고 주소를 알려 준다. 사용자가 "시연에 올려줘"라고 하면 이것이다.
  - **작업별 주소:** 작업 창마다 자기 작업 전용 주소 `voca-timeline-test-<작업이름>.vercel.app`에 올린다(예: `voca-timeline-test-recall`). 그 창의 작업만 보인다.
    ```bash
    vercel deploy --archive=tgz --yes                                        # 출력된 배포 주소를 아래에
    vercel alias set <배포 주소> voca-timeline-test-<작업이름>.vercel.app
    ```
  - **합쳐 보기 주소: https://voca-timeline-test.vercel.app** — 아직 운영에 안 올라간 `work/*` 브랜치를 최신 `origin/main` 위에 모두 합친 `work/integration` 브랜치를 올린다. 여러 창 작업이 같이 어떻게 보이는지 확인용.
    - 한 창의 작업만 이 주소에 올리지 않는다(다른 창 작업이 사라진 것처럼 보임, 2026-12-23 실제로 남).
    - 다시 만들 땐 `work/integration`을 `origin/main`에서 새로 만들고 각 브랜치를 merge. 충돌은 임의로 고르지 말고 사용자에게 묻는다. 운영 반영은 이 브랜치가 아니라 각 작업 브랜치에서 따로 한다.
  - 작업 공간에 `.vercel/`이 없으면 이 폴더 것을 복사해 둔다(같은 `voca-timeline` 프로젝트로 올라가게. 새 프로젝트를 만들지 않는다).
  - 테스트 주소에서는 로그인 없이 시연 메뉴(관리자 모드)가 뜬다(`src/lib/demo.ts`의 `TEST_HOST`). 운영 사이트에는 시연 메뉴가 없다.
  - Vercel 로그인된 브라우저에서만 열린다(배포 보호). 진도 서버(Redis)는 운영과 같으니, 시연 모드가 아닌 실제 로그인으로 공부하면 진짜 계정 진도에 저장된다.
  - 올린 뒤 어떤 작업이 올라가 있는지 사용자에게 말한다.
- **작업 창(세션)마다 자기 작업 공간에서 작업한다.** 여러 창이 같은 폴더를 동시에 고치면 파일이 덮어써지고, 커밋·push에 남의 작업이 섞인다.
  - 시작할 때 이 폴더(`voca-studying`)에서 바로 파일을 고치지 않는다. 먼저 자기 작업 공간을 만든다:
    ```bash
    git fetch
    git worktree add ../voca-wt/<작업이름> -b work/<작업이름> origin/main   # 예: work/scroll-fix
    ```
    - 새 작업 공간에 `node_modules`는 이 폴더 것을 연결(Windows: `New-Item -ItemType Junction`)하고, `.env*` 파일은 복사한다.
    - 개발 서버는 다른 창과 겹치지 않는 포트로 띄운다.
  - 커밋은 자기 브랜치(`work/...`)에만 한다. 이 폴더의 `main`은 건드리지 않는다.
  - **운영 반영(허락받은 뒤):** `git fetch` → 자기 브랜치를 `origin/main` 위로 rebase → 검사 통과 → `git push origin HEAD:main`. 자기 작업만 올라가게 된다.
    - rebase 중 다른 창 작업과 충돌하면 임의로 고르지 말고 사용자에게 묻는다.
    - push한 뒤엔 이 폴더(`voca-studying`)의 `main`도 최신으로 받는다: `git -C <이 폴더> fetch` → `git -C <이 폴더> merge --ff-only origin/main`. 새 작업 창은 이 폴더의 `CLAUDE.md`를 읽으므로, 뒤처지면 예전 규칙을 따른다. (이 폴더에서 파일을 고치지 않는다는 규칙의 유일한 예외. 받기가 실패하면 강제로 덮지 말고 사용자에게 알린다.)
  - 작업이 끝나 운영에 반영됐으면 작업 공간을 지운다: `git worktree remove ../voca-wt/<작업이름>`, `git branch -d work/<작업이름>`.
- **커밋 메시지에 AI 공동 작성자(Co-Authored-By: Claude …)나 "Generated with Claude" 같은 AI 표기를 절대 넣지 않는다.** PR 본문도 마찬가지.
- 커밋 메시지는 한국어로, 무엇을 왜 바꿨는지 한 줄 요약 + 필요하면 본문.
- 비밀 파일(`.env*`, `.vercel/`), 빌드 결과물(`dist/`), 홍보 캡처(`promo/`), PDF는 커밋하지 않는다(`.gitignore`에 있음).
- `vercel deploy --prod`(직접 운영 배포)는 쓰지 않는다. 운영 반영은 허락받은 push로만.

## 검사 (커밋 전에 통과해야 함)

```bash
npx tsc -p tsconfig.json          # 타입 검사
npx vitest run                    # 테스트 (SRS, 진행 흐름, 퀴즈 출제 전수 검사, 진도 동기화)
python -I scripts/check_posts.py           # 트윗 데이터: 형식·길이·금지어
python -I scripts/check_repeat.py          # 말버릇 반복·이모지·띄어쓰기
python -I scripts/check_leak.py            # 트윗에 단어 뜻이 노출됐는지
npx vite build                    # 빌드
```

데이터(`src/data/posts/*.json`)를 바꾸지 않았으면 파이썬 검사 세 개는 건너뛰어도 된다.
- 현재 `check_repeat.py`는 기존 데이터(ㅋㅋ·ㅠㅠ·이왜진 등 말버릇 과다)로 실패 중이며, 정리는 사용자가 보류함(2026-12-18). 새로 바꾼 트윗이 반복을 더 늘리지 않는지만 확인한다.
- 진도 동기화(`src/lib/sync.ts`, `api/sync.ts`)를 고치면 `src/lib/sync.test.ts`를 반드시 통과시킨다. 이 테스트는 실제로 났던 진도 덮어쓰기 사고(첫 로그인·재로그인)를 재현한다.

## 구조

- `src/data/words.json` — 30 Day, 3,155단어 (`scripts/extract_words.py`로 PDF에서 추출)
- `src/data/posts/dayXX.json` — 단어별 트윗(`tw`), 예문(`en`/`ko`), 헷갈리는 단어(`cf`)
- `src/lib/store.ts` — 진도 저장소(하루 흐름 p1→p2→p3→quiz→done, 복습, 보스전). 기기에는 localStorage
- `src/lib/account.ts` — 로그인(Firebase Authentication: 구글·이메일). Firebase 코드는 첫 화면과 따로 받는다(동적 import)
- `src/lib/sync.ts` + `api/sync.ts` — 로그인 계정의 진도를 서버(Upstash Redis `voca:user:fb:<uid>`)와 동기화
  - 로그인 후 서버를 먼저 확인하기 전엔 저장하지 않음, 처음 맞추는 기기는 계정 진도를 받음
  - 저장: 공부하는 동안 2분마다 모아서, 앱을 닫거나 다른 앱으로 넘어갈 때는 바로
  - 받기: 알림 벨(아래), 앱을 열 때·돌아올 때·인터넷 재연결 때, 예비로 화면이 보이는 동안 5분마다
  - 서버는 학습량(Day·카드)이 줄어드는 저장을 거절(409). 진도 초기화·가져오기만 `allowShrink`로 허용
  - 예전 Clerk 가입자 이전: `voca:migrate:<이메일>` → 예전 진도 `voca:user:<Clerk id>`(인증된 이메일, 불러올 때 1회)
- `src/lib/notify.ts` — 진도 '알림 벨'(Firestore). 저장에 성공하면 `sync/{uid}`에 `updatedAt`만 쓰고, 다른 기기는 이 문서를 듣다가 바뀌면 바로 받음(1~2초). 실패해도 조용히 넘어감(위의 받기 경로가 대신함)
  - 규칙은 `firestore.rules`(자기 문서만, `updatedAt` 숫자 하나만). **push로 배포되지 않는다**: 고치면 `firebase deploy --only firestore:rules`
- `src/lib/demo.ts` — 시연 모드(시연 전용 계정에서만 설정에 보임). 진짜 진도는 따로 두고 시연용 진도로 바꿈, 시연 중엔 서버와 동기화 안 함
- `src/lib/tts.ts` — 발음. Kokoro(af_heart) 녹음 `public/audio/{w,s}/<id>.mp3`, Day별 묶음 `public/audio/pack/dXX.bin`(요청 1건)
  - 녹음을 새로 만들면: `scripts/gen_audio.py`(생성·무음 다듬기) → `scripts/pack_audio.py`(묶음) → `tts.ts`의 `AUDIO_VERSION` 올리기(1년 캐시)
  - 트윗마다 미리 받기 같은 파일별 요청은 넣지 않는다(Vercel CDN 요청 한도를 빠르게 씀)
- `src/lib/srs.ts` — 망각 곡선 복습 간격(1·3·7·14·30·60일)
- `src/components/` — X 스타일 화면(Home, Notifications, Search, Bookmarks, Profile, Boss 등)
- `docs/tone-guide.md` — 트윗 말투 가이드(자연스러운 트위터 말투 + 유머, 반복 상한, 금지어)
- `scripts/capture.mjs` — 아이폰 해상도 캡처(개발 서버 5199 포트 필요)

## 운영 환경

- Vercel Pro. 환경 변수: `VITE_FIREBASE_API_KEY`·`VITE_FIREBASE_PROJECT_ID`·`VITE_FIREBASE_APP_ID`(공개), `FIREBASE_PROJECT_ID`, `KV_REST_API_URL`·`KV_REST_API_TOKEN`(Upstash)
- `vercel.json`: `/__/auth`·`/__/firebase`를 `voca-timeline.firebaseapp.com`으로 프록시(구글 리디렉트 로그인용), `/audio/*` 1년 캐시
- 사용량 확인: `vercel billing usage --breakdown daily`
- Firebase(프로젝트 `voca-timeline`): Authentication(로그인), Firestore(서울 `asia-northeast3`, 알림 벨 전용). `firebase` CLI가 이 프로젝트에 연결돼 있음(`.firebaserc`)
- **주소(도메인)를 바꾸거나 추가하면 두 곳에 같이 넣는다.** 하나라도 빠지면 로그인이 통째로 안 된다(2026-12-18에 API 키 웹사이트 목록에 운영 주소가 빠져 로그인·토큰 갱신이 모두 거절된 적 있음)
  - Google Cloud 콘솔 → API 및 서비스 → 사용자 인증 정보 → Browser key → 웹사이트 제한사항 (지금: `voca-timeline.vercel.app`, `voca-timeline.firebaseapp.com`, `localhost:5199`, `localhost:5173`)
  - Firebase 콘솔 → Authentication → 설정 → 승인된 도메인
- 무료 한도와 감당 가능한 하루 사용자(2분 저장 기준 추정, 2026-12-18 하루 41명):
  - Upstash Redis 무료: 한 달 명령 50만 → 하루 약 180명. **먼저 부족해지는 곳.** 넘으면 Upstash 고정 요금제(250MB, 월 10달러, 명령 무제한)로 바꾼다
  - Firestore 무료(Spark): 하루 쓰기 2만·읽기 5만 → 하루 약 600명. 넘으면 그달은 알림 벨만 멈춤(진도 동기화는 계속)
  - 사용량: Vercel 대시보드 → Storage → voca-sync → Upstash 콘솔, Firebase 콘솔 → Firestore → 사용량
- 장애 시: 진도는 항상 기기(localStorage)에 먼저 저장되므로 Upstash·Firebase·로그인이 멈춰도 기기 진도는 남고, 복구되면 다시 올라간다
- 진도 백업: 매일 03:00(KST) `api/backup.ts`(Vercel Schedules `progress-backup`)가 비공개 Blob `voca-backup`에 `backups/progress-YYYY-MM-DD.json` 저장, 14일 보관. 복구는 `scripts/restore_backup.mjs`(미리 보기 → `--apply`). 지금 바로 백업: `vercel schedules invoke progress-backup`

## 트윗 문장 규칙

- `docs/tone-guide.md`를 따른다. 처음 배포한 말투(자연스러운 문장, 정상 띄어쓰기, 유머)가 기준이다.
- 바꿀 땐 전체를 갈아엎지 말고, 반복되는 말버릇만 다른 표현으로 바꾼다. 이모지는 쓰지 않는다.
- 심한 욕설과 남을 비난·비하하는 말만 금지. '개좋음', '개피곤' 같은 가벼운 강조는 괜찮다.
- 트윗에 한국어 뜻을 직접 쓰지 않는다(2·3회차에서 뜻을 가리기 때문). 상황으로만 짐작되게.
- 트윗을 검사·수정할 땐 `PROMPT.md`의 '6. 트윗 현실 검사 규칙'을 따른다. 흔히 겪는 일만, "알고 보니 내가 ~였음" 억지 반전 금지, "그냥 ~하면 되잖아?"로 풀리는 문제 금지, 닉네임과 내용 일치.

## 크롬 확장앱(Claude in Chrome) 사용

- 크롬으로 사이트를 열거나 분석할 땐 `PROMPT.md`의 '5. 크롬 확장앱으로 분석할 때: 토큰 아끼는 프롬프트' 규칙을 그대로 따른다.
- 요점: docs/에 이미 있는 분석부터 확인, 스크린샷 최소화, 페이지 통째로 읽지 말고 JS로 필요한 것만 추출, browser_batch로 묶기, 결과는 docs/에 저장해 재사용.

## UI 원칙

- X(트위터) 모바일 앱과 최대한 같게. X에 없는 요소(임의 배지·칩·배너)는 만들지 않는다.
- 화면을 보여 줄 땐 목업 대신 실제 렌더링 캡처를 쓴다.
