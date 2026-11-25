import { nextTick, onBeforeUnmount, onMounted, type Ref } from 'vue'

import type { PastOrder } from '../../model'

/**
 * The keyboard in "Your orders", as on the office's desk: up and down move through the
 * orders, right goes into the open one, and left or Escape come back to the list. On a
 * phone or tablet with a keyboard, up and down move the focus and Enter opens the order.
 */
export function useHistoryKeys({ listed, selected, desk, select }: {
  listed: Ref<PastOrder[]>
  selected: Ref<PastOrder | undefined>
  desk: Ref<boolean>
  select: (order: PastOrder) => unknown
}) {
  const row = (reference: string) => document.querySelector<HTMLElement>(`[data-order="${CSS.escape(reference)}"] > button`)
  const actions = () => [...document.querySelectorAll<HTMLElement>('[data-open-order] button:not(:disabled)')]

  async function focusRow(reference: string) {
    await nextTick()
    row(reference)?.focus()
  }

  function move(by: 1 | -1) {
    const focused = document.activeElement?.closest<HTMLElement>('[data-order]')?.dataset.order
    const current = desk.value ? selected.value?.reference : focused
    const index = listed.value.findIndex((order) => order.reference === current)
    const next = index === -1 ? listed.value[0] : listed.value[index + by]
    if (!next) return
    if (desk.value) select(next)
    void focusRow(next.reference)
  }

  function onKey(event: KeyboardEvent) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const target = event.target as HTMLElement
    if (target.closest('input, textarea, select, [contenteditable="true"], dialog')) return
    const buttons = actions()
    const at = buttons.indexOf(target)
    if (at !== -1 && (event.key === 'ArrowLeft' || event.key === 'Escape')) {
      if (selected.value) void focusRow(selected.value.reference)
    } else if (at !== -1 && (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'ArrowRight')) {
      buttons[at + (event.key === 'ArrowUp' ? -1 : 1)]?.focus()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      move(event.key === 'ArrowDown' ? 1 : -1)
    } else if (event.key === 'ArrowRight' && desk.value && buttons[0]) {
      buttons[0].focus()
    } else return
    event.preventDefault()
  }

  onMounted(() => window.addEventListener('keydown', onKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
}
