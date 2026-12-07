<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import { type ConfirmedNotice, isSettled, offersUndo } from '../../model/notice'
import { undoKeyLabel } from './undoKey'

/**
 * "Confirmed · Main kitchen · Tomorrow", with Undo while it can be taken back (never when the
 * business invoices with no wait), after each confirmation. A
 * confirmation that failed says "Not confirmed" with Try again. One refused
 * because the kitchen changed the order says so, and opens it.
 * On a phone it sits above the action bar; on a desk, at the bottom left.
 */
defineProps<{
  notice: ConfirmedNotice | undefined
  floating: boolean
  online: boolean
  retrying: boolean
  undoing: boolean
}>()
/** `hold`: the pointer or the keyboard is on it, or has left it. */
const emit = defineEmits<{ hold: [held: boolean]; retry: []; see: [reference: string]; undo: []; dismiss: [] }>()

const { t } = useI18n()

function title(kind: ConfirmedNotice['kind']): string {
  if (kind === 'failed') return t('office.notice.failed')
  if (kind === 'notAllowed') return t('common.notAllowed')
  if (kind === 'moved') return t('office.notice.moved')
  if (kind === 'changed') return t('office.notice.changed')
  if (kind === 'undone') return t('office.notice.undone')
  if (kind === 'undoFailed') return t('office.notice.undoFailed')
  if (kind === 'undoUnknown') return t('office.notice.undoUnknown')
  if (kind === 'undoChanged') return t('office.notice.undoChanged')
  if (kind === 'paid') return t('office.payment.recorded')
  if (kind === 'paidUndone') return t('office.payment.undone')
  if (kind === 'paidUndoFailed') return t('office.notice.undoFailed')
  return kind === 'undoExpired' ? t('office.notice.undoExpired') : t('office.notice.confirmed')
}
</script>

<template>
  <!-- Floating, it goes to the one notice place (shared/NoticeHost.vue); in a bar, it sits above the buttons. -->
  <Teleport defer to="#notice-host" :disabled="!floating">
  <div role="status" aria-live="polite">
    <Transition name="ui-notice">
      <div
        v-if="notice"
        class="pointer-events-auto flex flex-wrap items-center gap-x-2 rounded-lg bg-ink py-1.5 pr-1.5 pl-4 text-ground shadow-float"
        :class="floating ? '' : 'mb-2.5'"
        @mouseenter="emit('hold', true)"
        @mouseleave="emit('hold', false)"
        @focusin="emit('hold', true)"
        @focusout="emit('hold', false)"
      >
        <!-- When the text is large or the words long, Undo and Close move to a line of their own. -->
        <p class="flex min-w-[min(100%,11rem)] flex-1 items-start gap-2 py-1">
          <AppIcon :name="!isSettled(notice) ? 'alert' : 'check'" :size="20" class="mt-0.5" />
          <span class="min-w-0">
            <span class="block font-bold">{{ title(notice.kind) }}</span>
            <span class="block text-sm opacity-80 [overflow-wrap:anywhere]">{{ notice.label }}</span>
          </span>
        </p>
        <span class="ml-auto flex items-center">
          <AsyncButton
            v-if="notice.kind === 'failed'"
            class="pressable min-h-11 shrink-0 rounded-lg px-3 font-bold underline underline-offset-4 hover:bg-ground/10 active:bg-ground/15 disabled:opacity-60"
            :busy="retrying"
            :disabled="!online"
            :label="t('office.notice.tryAgain')"
            :busy-label="t('office.confirming')"
            @click="emit('retry')"
          />
          <template v-else-if="notice.kind === 'changed'">
            <button
              v-if="notice.references.length === 1 && notice.references[0]"
              type="button"
              class="pressable min-h-11 shrink-0 rounded-lg px-3 font-bold underline underline-offset-4 hover:bg-ground/10 active:bg-ground/15"
              @click="emit('see', notice.references[0])"
            >
              {{ t('office.notice.see') }}
            </button>
          </template>
          <button
            v-else-if="offersUndo(notice, Date.now())"
            type="button"
            class="pressable min-h-11 shrink-0 rounded-lg px-3 font-bold underline underline-offset-4 hover:bg-ground/10 active:bg-ground/15 disabled:opacity-60"
            :disabled="undoing"
            :aria-keyshortcuts="notice.paymentId ? undefined : undoKeyLabel() === '⌘Z' ? 'Meta+Z' : 'Control+Z'"
            @click="emit('undo')"
          >
            {{ undoing ? t('office.notice.undoing') : t('office.notice.undo') }}
          </button>
          <button
            type="button"
            class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-ground/10 active:bg-ground/15"
            :aria-label="t('order.close')"
            @click="emit('dismiss')"
          >
            <AppIcon name="close" :size="20" />
          </button>
        </span>
      </div>
    </Transition>
    <slot />
  </div>
  </Teleport>
</template>
