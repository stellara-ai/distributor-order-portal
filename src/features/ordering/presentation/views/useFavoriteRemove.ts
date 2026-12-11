import { onScopeDispose, ref } from 'vue'

import { UNDO_MS } from './useRemoveLine'

/**
 * Takes a favorite out with Undo: its ticket says so for a few seconds, and only then is it removed.
 * Leaving the screen, or taking out another, removes the one waiting at once. No question first: Undo is the safety.
 */
export function useFavoriteRemove(commit: (id: string) => void) {
  const waiting = ref<{ id: string; name: string }>()
  let timer: ReturnType<typeof setTimeout> | undefined

  function settle() {
    clearTimeout(timer)
    const removed = waiting.value
    waiting.value = undefined
    if (removed) commit(removed.id)
  }

  function remove(id: string, name: string) {
    settle()
    waiting.value = { id, name }
    timer = setTimeout(settle, UNDO_MS)
  }

  function undo() {
    clearTimeout(timer)
    waiting.value = undefined
  }

  onScopeDispose(settle)

  return { waiting, remove, undo }
}
