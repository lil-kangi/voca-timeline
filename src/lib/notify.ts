import type { Firestore, Unsubscribe } from 'firebase/firestore'
import { firebaseApp } from './account'

// 진도 '알림 벨' (Firestore)
// - 진도를 계정(api/sync, Upstash)에 저장하면 Firestore의 sync/{uid} 문서에 그 저장 시각만 적는다.
// - 다른 기기는 이 문서를 듣고 있다가 시각이 바뀌는 순간 진도를 받아온다. 주기적으로 묻지 않아서
//   화면을 오래 켜 둬도 요청이 없고, 바뀔 때만 1번 읽는다 (Firestore 무료 한도: 하루 읽기 5만·쓰기 2만).
// - 규칙(firestore.rules): 자기 계정 문서만, updatedAt 숫자 하나만.
// Firestore 코드는 크기가 커서 로그인한 뒤에만 따로 받는다.

type Fs = typeof import('firebase/firestore')
let ready: Promise<{ fs: Fs; db: Firestore } | null> | null = null
function load() {
  ready ??= (async () => {
    const app = await firebaseApp()
    if (!app) return null
    const fs = await import('firebase/firestore')
    return { fs, db: fs.getFirestore(app) }
  })().catch(() => null)
  return ready
}

let unsub: Unsubscribe | null = null
let listeningUid = ''

/** 이 계정의 벨을 듣는다. 다른 기기가 진도를 저장하면 onRing(저장 시각) */
export async function listenBell(uid: string, onRing: (updatedAt: number) => void) {
  if (listeningUid === uid) return
  stopBell()
  listeningUid = uid
  const f = await load()
  if (!f || listeningUid !== uid) return
  unsub = f.fs.onSnapshot(
    f.fs.doc(f.db, 'sync', uid),
    (snap) => {
      const t = snap.get('updatedAt')
      if (typeof t === 'number') onRing(t)
    },
    () => {
      // 권한·한도 문제 등: 조용히 넘어간다 (앱으로 돌아올 때 받아오기는 그대로 동작)
    },
  )
}

export function stopBell() {
  unsub?.()
  unsub = null
  listeningUid = ''
}

/** 진도를 계정에 저장했다고 다른 기기에 알린다 */
export async function ringBell(uid: string, updatedAt: number) {
  const f = await load()
  if (!f) return
  await f.fs.setDoc(f.fs.doc(f.db, 'sync', uid), { updatedAt }).catch(() => {})
}
