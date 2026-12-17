import { useClerk, useUser } from '@clerk/react'

/** Clerk 공개 키 (Vercel의 Clerk 연동이 NEXT_PUBLIC_ 이름으로 넣어 준다) */
export const CLERK_KEY: string | undefined = import.meta.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

/** 로그인 계정 정보. 키가 없는 로컬 개발에선 로그인 기능 자체가 없다 (빌드 시점에 정해져서 훅 순서가 바뀌지 않음) */
export function useAccount() {
  if (!CLERK_KEY) return { enabled: false, loaded: false, signedIn: false, email: undefined, clerk: undefined }
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const { user, isLoaded, isSignedIn } = useUser()
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const clerk = useClerk()
  return {
    enabled: true,
    loaded: isLoaded,
    signedIn: !!isSignedIn,
    email: isSignedIn ? (user?.primaryEmailAddress?.emailAddress ?? '') : undefined,
    clerk,
  }
}
