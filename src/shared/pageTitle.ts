import { onScopeDispose, ref, watchEffect } from 'vue'

/** What the screen now open is called; the browser's tab adds the app's name. */
export const pageTitle = ref<string>()

/** Names the browser's tab while the screen is open. */
export function usePageTitle(title: () => string): void {
  watchEffect(() => (pageTitle.value = title()))
  onScopeDispose(() => {
    if (pageTitle.value === title()) pageTitle.value = undefined
  })
}
