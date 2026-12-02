import { computed, ref } from 'vue'

/**
 * Installing the app on the phone or computer. Where the browser offers its own install box
 * (Chrome, Edge, Android), the menu opens it; on an iPhone or iPad, the menu shows the two steps
 * through Share. Nothing is offered once the app is installed.
 */

interface InstallPrompt extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const offered = ref<InstallPrompt>()
const standalone = ref(false)
/** The name under the app's icon on the home screen: the business's, once its install details are read. */
export const homeScreenName = ref<string>()

if (typeof window !== 'undefined') {
  const display = window.matchMedia?.('(display-mode: standalone)')
  standalone.value = Boolean(display?.matches) || (navigator as Navigator & { standalone?: boolean }).standalone === true
  display?.addEventListener?.('change', (event) => (standalone.value = event.matches))
  window.addEventListener('beforeinstallprompt', (event) => {
    // Kept for the menu's Install app, instead of the browser's own banner.
    event.preventDefault()
    offered.value = event as InstallPrompt
  })
  window.addEventListener('appinstalled', () => {
    offered.value = undefined
    standalone.value = true
  })
}

/** An iPhone or iPad's own browser, where installing is Share, then Add to Home Screen. */
function onApple(): boolean {
  const agent = navigator.userAgent
  return /iPhone|iPad|iPod/.test(agent) || (agent.includes('Macintosh') && navigator.maxTouchPoints > 1)
}

export function useInstall() {
  const apple = typeof navigator !== 'undefined' && onApple()
  return {
    /** Running as the installed app. */
    installed: computed(() => standalone.value),
    /** An iPhone or iPad: installing is through Share, and links always open in the browser. */
    apple,
    /** The browser offers its own install box (Chrome, Edge, Android). */
    offered: computed(() => offered.value !== undefined),
    /** Something can be offered: the browser's box, or the iPhone steps. */
    available: computed(() => !standalone.value && (offered.value !== undefined || apple)),
    /** Opens the browser's install box; false when it has none and the steps should be shown. */
    async install(): Promise<boolean> {
      const prompt = offered.value
      if (!prompt) return false
      await prompt.prompt()
      const { outcome } = await prompt.userChoice
      if (outcome === 'accepted') offered.value = undefined
      return true
    },
  }
}
