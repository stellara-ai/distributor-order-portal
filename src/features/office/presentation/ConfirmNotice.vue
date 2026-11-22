<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import AppIcon from '@/shared/AppIcon.vue'
import { useDesk } from '@/shared/useDesk'
import { useUndoConfirm } from '../data/queries'
import { useConfirmNotice } from './confirmNotice'

/**
 * "Confirmed · Main kitchen · Tomorrow", with Undo, after each confirmation. It goes
 * by itself after a few seconds, but never while the pointer or the keyboard is on
 * it, nor after a failed Undo. Undo takes the order back to new and returns to it.
 * On a phone it sits above the action bar; on a desk, at the bottom left.
 */
defineProps<{ floating: boolean }>()

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const desk = useDesk()
const { current, dismiss } = useConfirmNotice()
const undoConfirm = useUndoConfirm()

const SHOWN_MS = 6000
const held = ref(false)
const failed = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

function arm() {
  clearTimeout(timer)
  if (!current.value || held.value || failed.value || undoConfirm.isPending.value) return
  timer = setTimeout(dismiss, SHOWN_MS)
}

watch(
  () => current.value?.id,
  () => {
    failed.value = false
    arm()
  },
  { immediate: true },
)
watch(held, arm)
onBeforeUnmount(() => clearTimeout(timer))

async function undo() {
  const notice = current.value
  if (!notice) return
  clearTimeout(timer)
  failed.value = false
  try {
    await undoConfirm.mutateAsync(notice.reference)
    dismiss()
    if (route.name === 'office-order') router.replace({ name: 'office-order', params: { reference: notice.reference } })
    else if (route.name === 'office-inbox' && desk.value) router.replace({ query: { ...route.query, order: notice.reference } })
  } catch {
    failed.value = true
  }
}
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
        <AppIcon :name="failed ? 'alert' : 'check'" :size="20" class="mt-0.5" />
        <span class="min-w-0">
          <span class="block font-bold">{{ failed ? t('office.notice.undoFailed') : t('office.notice.confirmed') }}</span>
          <span class="block text-sm opacity-80 [overflow-wrap:anywhere]">{{ current.location }}{{ t('order.summary.separator') }}{{ current.day }}</span>
        </span>
      </p>
      <span class="ml-auto flex items-center">
        <button
          type="button"
          class="pressable min-h-11 shrink-0 rounded-lg px-3 font-bold underline underline-offset-4 hover:bg-ground/10 active:bg-ground/15 disabled:opacity-60"
          :disabled="undoConfirm.isPending.value"
          @click="undo"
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
  </div>
</template>
