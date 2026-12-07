<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { useDesk } from '@/shared/useDesk'
import ConfirmNotice from '../components/ConfirmNotice.vue'
import UndoQuestion from '../components/UndoQuestion.vue'
import { isSettled, type Undoable } from '../../model/notice'
import { useNoticeStore } from '../../state/notice'
import { useOffice } from './useOffice'
import { useReversePayment } from '../../data/queries'

/**
 * The notice after each confirmation, on every office screen. It goes
 * by itself after a few seconds, but never while the pointer or the keyboard is on
 * it, nor after a failure; Undo stays on the order itself for as long as it is allowed.
 * Undo takes the order back to new and returns to it. A failure stays until it
 * is tried again or closed, whichever screen or row the Confirm came from.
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
const reversing = useReversePayment()

const SHOWN_MS = 6000
const held = ref(false)
const asking = useTemplateRef('asking')
// The notice stays while the question is open.
const askingOpen = ref(false)
/** The confirmation the question is about. */
const asked = ref<Undoable>()
let timer: ReturnType<typeof setTimeout> | undefined

function arm() {
  clearTimeout(timer)
  if (!current.value || !isSettled(current.value) || held.value || askingOpen.value || office.undoing.value || reversing.isPending.value) return
  timer = setTimeout(dismiss, SHOWN_MS)
}

watch(
  () => current.value?.id,
  arm,
  { immediate: true },
)
watch([held, askingOpen], arm)

/** Undo asks first: the order may already be on its way. */
function askUndo(target: Undoable | undefined) {
  if (!target || office.undoing.value) return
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

/**
 * A payment just recorded is taken back at once, as a mistake: nothing was sent out because of it.
 * It stays in the ledger as recorded and reversed.
 */
async function undoPayment() {
  const notice = current.value
  if (!notice?.paymentId || reversing.isPending.value) return
  clearTimeout(timer)
  const { paymentId, label } = notice
  try {
    await reversing.mutateAsync({ paymentId, kind: 'mistake', reason: t('office.payment.undoReason') })
    notices.show({ kind: 'paidUndone', references: [], label })
  } catch {
    notices.show({ kind: 'paidUndoFailed', references: [], paymentId, label })
  }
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
  <ConfirmNotice
    :notice="current"
    :floating="floating"
    :online="office.online.value"
    :retrying="retrying()"
    :undoing="office.undoing.value || reversing.isPending.value"
    @hold="held = $event"
    @retry="tryAgain"
    @see="see"
    @undo="current?.paymentId ? undoPayment() : askUndo(current)"
    @dismiss="dismiss"
  >
    <UndoQuestion ref="asking" :label="asked?.label ?? ''" @undo="undo" @close="askingOpen = false" />
  </ConfirmNotice>
</template>
