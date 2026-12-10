import { computed, onScopeDispose, ref } from 'vue'

import { useSessionSource } from '../../data/source'
import { type CodeWay, type SignedInUser, SignInError, type SignInProblem } from '../../model'

/** The provider sends one code a minute to an address. */
export const RESEND_MS = 60_000

/** The two steps of signing in: ask for a code, by text or by email, then type it. */
export function useSignIn(onSignedIn: (user: SignedInUser) => void) {
  const source = useSessionSource()
  const step = ref<'email' | 'code'>('email')
  const email = ref('')
  const sentBy = ref<CodeWay>('text')
  const working = ref(false)
  const problem = ref<SignInProblem>()
  const canResend = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined

  async function attempt(work: () => Promise<void>) {
    if (working.value) return
    working.value = true
    problem.value = undefined
    try {
      await work()
    } catch (error) {
      problem.value = error instanceof SignInError ? error.problem : 'offline'
      console.error('Signing in failed', error instanceof SignInError ? error.problem : error)
    } finally {
      working.value = false
    }
  }

  function waitToResend() {
    clearTimeout(timer)
    canResend.value = false
    timer = setTimeout(() => (canResend.value = true), RESEND_MS)
  }
  onScopeDispose(() => clearTimeout(timer))

  const requestCode = (address: string, by: CodeWay) =>
    attempt(async () => {
      email.value = address.trim().toLowerCase()
      await source.requestCode(email.value, by)
      sentBy.value = by
      step.value = 'code'
      waitToResend()
    })

  const verifyCode = (code: string) =>
    attempt(async () => {
      onSignedIn(await source.verifyCode(email.value, code.replace(/\D/g, '')))
    })

  function startOver() {
    step.value = 'email'
    problem.value = undefined
  }

  return {
    step,
    email,
    sentBy,
    working,
    problem,
    canResend: computed(() => canResend.value && !working.value),
    requestCode,
    verifyCode,
    resend: () => requestCode(email.value, sentBy.value),
    emailInstead: () => requestCode(email.value, 'email'),
    startOver,
  }
}
