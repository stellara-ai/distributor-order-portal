import type { Directive } from 'vue'

/**
 * Up and down move through a list's rows, as in every list of the app (owner, 2026-12-02): on a
 * `<ul>` (or a wrapper holding several), each `<li>`'s first link or button is a row. Home and End
 * go to the first and last. With `follow`, the row moved to also opens, as a desk's menu beside
 * its details does (Negocio's sections). Enter and Space open a row as any link or button does.
 * Never while typing in a field, nor from inside a dialog that is not the list's own.
 *
 *   <ul v-list-keys>…</ul>   <nav v-list-keys="{ follow: desk }">…</nav>
 */
export interface ListKeys {
  follow?: boolean
}

type Keyed = HTMLElement & { listKeys?: { options: ListKeys; handler: (event: KeyboardEvent) => void } }

const MOVES = ['ArrowDown', 'ArrowUp', 'Home', 'End']

/** The list's rows: each item's first link or button that can be pressed. */
export function rowsOf(list: HTMLElement): HTMLElement[] {
  return [...list.querySelectorAll<HTMLElement>('li')].flatMap((item) => {
    const row = item.querySelector<HTMLElement>('a[href], button:not(:disabled)')
    return row && row.closest('li') === item ? [row] : []
  })
}

/** Where a key moves from the row at `at` (-1: none focused), among `count` rows. */
export function nextRow(key: string, at: number, count: number): number | undefined {
  if (count === 0) return undefined
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  if (at === -1) return key === 'ArrowDown' ? 0 : count - 1
  const next = at + (key === 'ArrowDown' ? 1 : -1)
  return next >= 0 && next < count ? next : undefined
}

function onKey(list: Keyed, event: KeyboardEvent) {
  if (!MOVES.includes(event.key) || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const target = event.target as HTMLElement
  if (target.closest('input, textarea, select, [contenteditable="true"]')) return
  const dialog = target.closest('dialog, [role="dialog"]')
  if (dialog && !dialog.contains(list)) return
  const rows = rowsOf(list)
  const at = rows.findIndex((row) => row === target || row.contains(target))
  const next = nextRow(event.key, at, rows.length)
  event.preventDefault()
  if (next === undefined || next === at) return
  const row = rows[next]
  row?.focus()
  if (list.listKeys?.options.follow) row?.click()
}

export const vListKeys: Directive<Keyed, ListKeys | undefined> = {
  mounted(list, { value }) {
    // Marks the list for its look: a row reached by the keyboard looks chosen, never ringed (main.css).
    list.dataset.listKeys = value?.follow ? 'follow' : ''
    const handler = (event: KeyboardEvent) => onKey(list, event)
    list.listKeys = { options: value ?? {}, handler }
    list.addEventListener('keydown', handler)
  },
  updated(list, { value }) {
    list.dataset.listKeys = value?.follow ? 'follow' : ''
    if (list.listKeys) list.listKeys.options = value ?? {}
  },
  unmounted(list) {
    if (list.listKeys) list.removeEventListener('keydown', list.listKeys.handler)
  },
}
