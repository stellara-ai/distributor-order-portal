import { onScopeDispose, ref, watchEffect } from 'vue'

/** What the screen now open is called; the browser's tab adds the business's name, else the app's. */
export const pageTitle = ref<string>()

/** The business the app is open for, once known: it names the browser's tab in place of the app. */
export const siteName = ref<string>()

/** Names the browser's tab while the screen is open. */
export function usePageTitle(title: () => string): void {
  watchEffect(() => (pageTitle.value = title()))
  onScopeDispose(() => {
    if (pageTitle.value === title()) pageTitle.value = undefined
  })
}
