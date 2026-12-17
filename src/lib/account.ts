import { initializeApp } from 'firebase/app'
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  createUserWithEmailAndPassword,
  getRedirectResult,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  onIdTokenChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithRedirect,
  signOut as fbSignOut,
  type Auth,
  type User,
} from 'firebase/auth'
import { useSyncExternalStore } from 'react'

// 로그인: Firebase Authentication (구글 · 이메일/비밀번호)
// 설정값은 웹에 공개되는 값이라 VITE_ 환경 변수로 넣는다. 없으면(로컬 개발) 로그인 기능 자체를 끈다.
const API_KEY: string | undefined = import.meta.env.VITE_FIREBASE_API_KEY
const PROJECT_ID: string | undefined = import.meta.env.VITE_FIREBASE_PROJECT_ID
const APP_ID: string | undefined = import.meta.env.VITE_FIREBASE_APP_ID

export const AUTH_ENABLED = !!(API_KEY && PROJECT_ID && APP_ID)

let auth: Auth | undefined
if (AUTH_ENABLED) {
  const app = initializeApp({
    apiKey: API_KEY,
    projectId: PROJECT_ID,
    appId: APP_ID,
    // 로그인 창(/__/auth)을 우리 주소로 프록시한다(vercel.json). 사파리 등에서 리디렉트 로그인이 막히지 않게.
    authDomain: location.host,
  })
  // popupRedirectResolver가 없으면 구글 로그인(리디렉트)이 바로 실패한다
  auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence], popupRedirectResolver: browserPopupRedirectResolver })
  auth.languageCode = 'ko'
}

type AccountState = { loaded: boolean; user: User | null; error: string }
let state: AccountState = { loaded: !AUTH_ENABLED, user: null, error: '' }
const subs = new Set<() => void>()
const set = (s: AccountState) => {
  state = s
  subs.forEach((f) => f())
}

if (auth) {
  // 구글 로그인에서 돌아왔을 때 생긴 오류 (예: 같은 이메일이 다른 방식으로 가입돼 있음)
  getRedirectResult(auth).catch((e: { code?: string }) => set({ ...state, error: authErrorText(e?.code) }))
  onIdTokenChanged(auth, (user) => set({ ...state, loaded: true, user }))
}

// 인증 메일 링크를 누르고 앱으로 돌아오면 인증 상태를 새로 받는다
if (auth && typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && auth?.currentUser && !auth.currentUser.emailVerified) void reloadUser().catch(() => {})
  })

export const clearAuthError = () => state.error && set({ ...state, error: '' })

export function useAccount() {
  const s = useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      return () => subs.delete(cb)
    },
    () => state,
  )
  return {
    enabled: AUTH_ENABLED,
    loaded: s.loaded,
    signedIn: !!s.user,
    userId: s.user?.uid,
    email: s.user ? (s.user.email ?? '') : undefined,
    emailVerified: !!s.user?.emailVerified,
    error: s.error,
  }
}

/** 서버(api/sync)에 보낼 로그인 토큰 */
export async function getIdToken(): Promise<string | null> {
  const u = auth?.currentUser
  return u ? u.getIdToken() : null
}

export async function signInGoogle() {
  if (!auth) return
  await signInWithRedirect(auth, new GoogleAuthProvider())
}

export async function signInEmail(email: string, password: string) {
  if (!auth) return
  await signInWithEmailAndPassword(auth, email.trim(), password)
}

export async function signUpEmail(email: string, password: string) {
  if (!auth) return
  const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password)
  // 이메일 인증을 마쳐야 예전 계정의 진도를 이어받을 수 있다(남의 이메일로 가입해 진도를 가져가는 것 방지)
  await sendEmailVerification(user).catch(() => {})
}

export async function resendVerification() {
  const u = auth?.currentUser
  if (u) await sendEmailVerification(u)
}

/** 인증 메일의 링크를 누르고 돌아왔을 때 최신 상태로 */
export async function reloadUser() {
  const u = auth?.currentUser
  if (!u) return
  await u.reload()
  await u.getIdToken(true)
  set({ ...state, loaded: true, user: auth!.currentUser })
}

export async function resetPassword(email: string) {
  if (!auth) return
  await sendPasswordResetEmail(auth, email.trim())
}

export async function signOut() {
  if (auth) await fbSignOut(auth)
}

export function authErrorText(code?: string): string {
  switch (code) {
    case 'auth/invalid-email':
      return '이메일 주소 형식이 맞지 않아요.'
    case 'auth/missing-password':
      return '비밀번호를 입력해 주세요.'
    case 'auth/weak-password':
      return '비밀번호는 6자 이상으로 해 주세요.'
    case 'auth/email-already-in-use':
      return '이미 가입된 이메일이에요. 로그인해 주세요.'
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return '이메일이나 비밀번호가 맞지 않아요.'
    case 'auth/too-many-requests':
      return '시도가 너무 많아요. 잠시 뒤 다시 해 주세요.'
    case 'auth/account-exists-with-different-credential':
      return '이 이메일은 다른 방법으로 가입돼 있어요. 처음 가입한 방법으로 로그인해 주세요.'
    case 'auth/network-request-failed':
      return '인터넷 연결을 확인해 주세요.'
    case undefined:
    case '':
      return ''
    default:
      return '로그인하지 못했어요. 잠시 뒤 다시 해 주세요.'
  }
}
