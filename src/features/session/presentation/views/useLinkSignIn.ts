import { ref } from 'vue'

import { tokenHashOf } from '@core/signInLink'

import { useSessionSource } from '../../data/source'
import { type SignedInUser, SignInError, type SignInProblem } from '../../model'

/**
 * Signing in with the link sent with a code: only when the person taps, since email scanners and
 * the previews phones make of texted links open the page by themselves (`@core/signInLink`).
 */
export function useLinkSignIn(fragment: string, onSignedIn: (user: SignedInUser) => void) {
  const source = useSessionSource()
  const token = tokenHashOf(fragment)
  const working = ref(false)
  const problem = ref<SignInProblem | undefined>(token ? undefined : 'wrongCode')

  async function signIn() {
    if (!token || working.value) return
    working.value = true
    problem.value = undefined
    try {
      onSignedIn(await source.signInWithLink(token))
    } catch (error) {
      problem.value = error instanceof SignInError ? error.problem : 'offline'
      console.error('Signing in with a link failed', error instanceof SignInError ? error.problem : error)
    } finally {
      working.value = false
    }
  }

  return { working, problem, signIn }
}
