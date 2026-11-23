<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import AppIcon from '@/shared/AppIcon.vue'
import { useDesk } from '@/shared/useDesk'
import { useUndoConfirm } from '../../data/queries'
import { useConfirmNotice } from './confirmNotice'
import { undoKeyLabel } from './undoKey'
import { useOffice } from '../views/useOffice'

/**
 * "Confirmed · Main kitchen · Tomorrow", with Undo, after each confirmation. It goes
 * by itself after a few seconds, but never while the pointer or the keyboard is on
 * it, nor after a failure. Undo takes the order back to new and returns to it. A
 * confirmation that failed says "Not confirmed" with Try again, and stays until it
 * is tried again or closed, whichever screen or row the Confirm came from.
 * On a phone it sits above the action bar; on a desk, at the bottom left.
 * Undo, by its button or by Ctrl+Z (⌘Z on a Mac), first asks the office to be sure
 * the order has not been prepared or sent out; Keep confirmed is the default.
 */
defineProps<{ floating: boolean }>()

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const desk = useDesk()
const { current, dismiss } = useConfirmNotice()
const undoConfirm = useUndoConfirm()
const office = useOffice()

const SHOWN_MS = 6000
const held = ref(false)
const asking = ref<HTMLDialogElement>()
const keepButton = ref<HTMLButtonElement>()
// The notice stays while the question is open.
const askingOpen = ref(false)
const undoFailed = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

function arm() {
  clearTimeout(timer)
  if (!current.value || current.value.kind === 'failed' || held.value || askingOpen.value || undoFailed.value || undoConfirm.isPending.value) return
  timer = setTimeout(dismiss, SHOWN_MS)
}

watch(
  () => current.value?.id,
  () => {
    undoFailed.value = false
    arm()
  },
  { immediate: true },
)
watch([held, askingOpen], arm)

/** Undo asks first: the order may already be on its way. */
async function askUndo() {
  if (!current.value || current.value.kind !== 'confirmed' || undoConfirm.isPending.value) return
  askingOpen.value = true
  asking.value?.showModal()
  await nextTick()
  keepButton.value?.focus()
}

function keepConfirmed() {
  asking.value?.close()
}

function confirmUndo() {
  asking.value?.close()
  undo()
}

// Ctrl+Z (⌘Z on a Mac) while a confirmation can be undone; never while typing or in another window.
function onKey(event: KeyboardEvent) {
  if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'z') return
  const target = event.target as HTMLElement
  if (target.closest('input, textarea, select, [contenteditable="true"]')) return
  if (document.querySelector('dialog[open]')) return
  if (current.value?.kind !== 'confirmed') return
  event.preventDefault()
  askUndo()
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  clearTimeout(timer)
  window.removeEventListener('keydown', onKey)
})

async function undo() {
  const notice = current.value
  if (!notice) return
  clearTimeout(timer)
  undoFailed.value = false
  try {
    // Undo is safe to repeat, so a batch that half-fails can simply be undone again.
    for (const reference of notice.references) await undoConfirm.mutateAsync(reference)
    dismiss()
    // One order: go back to it. A batch goes back to the list as it was.
    const [only] = notice.references
    if (notice.references.length !== 1 || !only) return
    if (route.name === 'office-order') router.replace({ name: 'office-order', params: { reference: only } })
    else if (route.name === 'office-inbox' && desk.value) {
      await router.replace({ query: { ...route.query, order: only } })
      // The Undo button has gone; the keyboard carries on from the order brought back.
      await nextTick()
      document.querySelector<HTMLElement>(`[data-reference="${only}"]`)?.focus()
    }
  } catch {
    undoFailed.value = true
  }
}

function title(): string {
  if (current.value?.kind === 'failed') return t('office.notice.failed')
  return undoFailed.value ? t('office.notice.undoFailed') : t('office.notice.confirmed')
}

function tryAgain() {
  const notice = current.value
  if (!notice) return
  const [only] = notice.references
  if (notice.references.length === 1 && only) office.confirmOne(only)
  else office.confirmMany(notice.references)
}

const retrying = () =>
  office.confirmingMany.value || (current.value?.references.length === 1 && office.confirming.value === current.value.references[0])
</script>

<template>
  <div
    role="status"
    aria-live="polite"
    :class="
      floating
        ? 'pointer-events-none fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] z-30 desk:right-auto desk:left-6 desk:w-[26rem]'
        : ''
    "
  >
    <div
      v-if="current"
      class="pointer-events-auto flex flex-wrap items-center gap-x-2 rounded-xl bg-ink py-1.5 pr-1.5 pl-4 text-ground shadow-[0_6px_24px_-6px_rgb(0_0_0/0.35)]"
      :class="floating ? '' : 'mb-2.5'"
      @mouseenter="held = true"
      @mouseleave="held = false"
      @focusin="held = true"
      @focusout="held = false"
    >
      <!-- When the text is large or the words long, Undo and Close move to a line of their own. -->
      <p class="flex min-w-[min(100%,11rem)] flex-1 items-start gap-2 py-1">
        <AppIcon :name="current.kind === 'failed' || undoFailed ? 'alert' : 'check'" :size="20" class="mt-0.5" />
        <span class="min-w-0">
          <span class="block font-bold">{{ title() }}</span>
          <span class="block text-sm opacity-80 [overflow-wrap:anywhere]">{{ current.label }}</span>
        </span>
      </p>
      <span class="ml-auto flex items-center">
        <button
          v-if="current.kind === 'failed'"
          type="button"
          class="pressable min-h-11 shrink-0 rounded-lg px-3 font-bold underline underline-offset-4 hover:bg-ground/10 active:bg-ground/15 disabled:opacity-60"
          :disabled="retrying() || !office.online.value"
          @click="tryAgain"
        >
          {{ retrying() ? t('office.confirming') : t('office.notice.tryAgain') }}
        </button>
        <button
          v-else
          type="button"
          class="pressable min-h-11 shrink-0 rounded-lg px-3 font-bold underline underline-offset-4 hover:bg-ground/10 active:bg-ground/15 disabled:opacity-60"
          :disabled="undoConfirm.isPending.value"
          :aria-keyshortcuts="undoKeyLabel() === '⌘Z' ? 'Meta+Z' : 'Control+Z'"
          @click="askUndo"
        >
          {{ undoConfirm.isPending.value ? t('office.notice.undoing') : t('office.notice.undo') }}
        </button>
        <button
          type="button"
          class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-ground/10 active:bg-ground/15"
          :aria-label="t('order.close')"
          @click="dismiss"
        >
          <AppIcon name="close" :size="20" />
        </button>
      </span>
    </div>

    <dialog
      ref="asking"
      class="pointer-events-auto m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-ground p-5 text-ink outline-none backdrop:bg-black/55"
      :aria-label="t('office.notice.undoTitle')"
      @close="askingOpen = false"
    >
      <h2 class="text-lg font-bold">{{ t('office.notice.undoTitle') }}</h2>
      <p class="mt-2 text-muted">{{ t('office.notice.undoWarning', { label: current?.label ?? '' }) }}</p>
      <div class="mt-5 flex flex-col gap-2">
        <button
          ref="keepButton"
          type="button"
          class="pressable min-h-12 rounded-xl bg-brand font-bold text-on-brand active:bg-brand-press"
          @click="keepConfirmed"
        >
          {{ t('office.notice.keepConfirmed') }}
        </button>
        <button
          type="button"
          class="pressable min-h-12 rounded-xl border border-problem font-semibold text-problem active:bg-problem-tint"
          @click="confirmUndo"
        >
          {{ t('office.notice.undoConfirm') }}
        </button>
      </div>
    </dialog>
  </div>
</template>
