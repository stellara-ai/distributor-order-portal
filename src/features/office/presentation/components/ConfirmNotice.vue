<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import AppIcon from '@/shared/AppIcon.vue'
import { useDesk } from '@/shared/useDesk'
import type { ConfirmedNotice, Undoable } from '../../model/notice'
import { useNoticeStore } from '../../state/notice'
import { undoKeyLabel } from './undoKey'
import UndoQuestion from './UndoQuestion.vue'
import { useOffice } from '../views/useOffice'

/**
 * "Confirmed · Main kitchen · Tomorrow", with Undo, after each confirmation. It goes
 * by itself after a few seconds, but never while the pointer or the keyboard is on
 * it, nor after a failure; Undo stays on the order itself for as long as it is allowed.
 * Undo takes the order back to new and returns to it. A
 * confirmation that failed says "Not confirmed" with Try again, and stays until it
 * is tried again or closed, whichever screen or row the Confirm came from. One refused
 * because the kitchen changed the order says so, and opens it.
 * On a phone it sits above the action bar; on a desk, at the bottom left.
 * Undo, by its button or by Ctrl+Z (⌘Z on a Mac), first asks the office to be sure
 * the order has not been prepared or sent out; Keep confirmed is the default.
 */
defineProps<{ floating: boolean }>()

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const desk = useDesk()
const notices = useNoticeStore()
const { current } = storeToRefs(notices)
const { dismiss, undoable } = notices
const office = useOffice()

const SHOWN_MS = 6000
const held = ref(false)
const asking = useTemplateRef('asking')
// The notice stays while the question is open.
const askingOpen = ref(false)
/** The confirmation the question is about. */
const asked = ref<Undoable>()
let timer: ReturnType<typeof setTimeout> | undefined

const settled = ({ kind }: ConfirmedNotice) => kind === 'confirmed' || kind === 'moved' || kind === 'undone'

function arm() {
  clearTimeout(timer)
  if (!current.value || !settled(current.value) || held.value || askingOpen.value || office.undoing.value) return
  timer = setTimeout(dismiss, SHOWN_MS)
}

watch(
  () => current.value?.id,
  arm,
  { immediate: true },
)
watch([held, askingOpen], arm)

/** Undo asks first: the order may already be on its way. */
function askUndo(target: Undoable) {
  if (office.undoing.value) return
  asked.value = target
  askingOpen.value = true
  asking.value?.open()
}

// Ctrl+Z (⌘Z on a Mac) while the latest confirmation can be undone, its notice gone or not; never while typing or in another window.
function onKey(event: KeyboardEvent) {
  if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'z') return
  const target = event.target as HTMLElement
  if (target.closest('input, textarea, select, [contenteditable="true"]')) return
  if (document.querySelector('dialog[open]')) return
  const latest = undoable()
  if (!latest) return
  event.preventDefault()
  askUndo(latest)
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  clearTimeout(timer)
  window.removeEventListener('keydown', onKey)
})

async function undo() {
  const target = asked.value
  if (!target) return
  clearTimeout(timer)
  if (!(await office.undo(target))) return
  // One order: go back to it. A batch goes back to the list as it was.
  const [only] = target.references
  if (target.references.length !== 1 || !only) return
  if (route.name === 'office-order') router.replace({ name: 'office-order', params: { reference: only } })
  else if (route.name === 'office-inbox' && desk.value) {
    await router.replace({ query: { ...route.query, order: only } })
    // The Undo button has gone; the keyboard carries on from the order brought back.
    await nextTick()
    document.querySelector<HTMLElement>(`[data-reference="${only}"]`)?.focus()
  }
}

function title(): string {
  const kind = current.value?.kind
  if (kind === 'failed') return t('office.notice.failed')
  if (kind === 'moved') return t('office.notice.moved')
  if (kind === 'changed') return t('office.notice.changed')
  if (kind === 'undone') return t('office.notice.undone')
  if (kind === 'undoFailed') return t('office.notice.undoFailed')
  return kind === 'undoExpired' ? t('office.notice.undoExpired') : t('office.notice.confirmed')
}

/** Opens the order as it is now. */
function see(reference: string) {
  dismiss()
  if (desk.value) router.push({ name: 'office-inbox', query: { order: reference } })
  else router.push({ name: 'office-order', params: { reference } })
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
      class="ui-motion-enter pointer-events-auto flex flex-wrap items-center gap-x-2 rounded-lg bg-ink py-1.5 pr-1.5 pl-4 text-ground shadow-float"
      :class="floating ? '' : 'mb-2.5'"
      @mouseenter="held = true"
      @mouseleave="held = false"
      @focusin="held = true"
      @focusout="held = false"
    >
      <!-- When the text is large or the words long, Undo and Close move to a line of their own. -->
      <p class="flex min-w-[min(100%,11rem)] flex-1 items-start gap-2 py-1">
        <AppIcon :name="!settled(current) ? 'alert' : 'check'" :size="20" class="mt-0.5" />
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
        <template v-else-if="current.kind === 'changed'">
          <button
            v-if="current.references.length === 1 && current.references[0]"
            type="button"
            class="pressable min-h-11 shrink-0 rounded-lg px-3 font-bold underline underline-offset-4 hover:bg-ground/10 active:bg-ground/15"
            @click="see(current.references[0])"
          >
            {{ t('office.notice.see') }}
          </button>
        </template>
        <button
          v-else-if="current.kind === 'confirmed' || current.kind === 'undoFailed'"
          type="button"
          class="pressable min-h-11 shrink-0 rounded-lg px-3 font-bold underline underline-offset-4 hover:bg-ground/10 active:bg-ground/15 disabled:opacity-60"
          :disabled="office.undoing.value"
          :aria-keyshortcuts="undoKeyLabel() === '⌘Z' ? 'Meta+Z' : 'Control+Z'"
          @click="askUndo(current)"
        >
          {{ office.undoing.value ? t('office.notice.undoing') : t('office.notice.undo') }}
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

    <UndoQuestion ref="asking" :label="asked?.label ?? ''" @undo="undo" @close="askingOpen = false" />
  </div>
</template>
