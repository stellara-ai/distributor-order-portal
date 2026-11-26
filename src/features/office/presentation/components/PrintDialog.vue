<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import type { Printer, PrintState } from '../../model/printing'

/**
 * Where to print an invoice: here, or one of the business's printers, which is sent it by
 * email. A phone prints from its own viewer: inside a page it would print only the first copy.
 */
defineProps<{ number: string; url: string; printers: readonly Printer[]; states: Readonly<Record<string, PrintState | undefined>>; desk: boolean }>()
const emit = defineEmits<{ local: []; remote: [printerId: string] }>()

const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const choice = 'raised pressable flex min-h-13 w-full items-center gap-3 rounded-lg border border-key-edge bg-key px-3.5 text-left active:bg-tap disabled:opacity-60'

function local() {
  sheet.value?.close()
  emit('local')
}

function stateText(state: PrintState): string {
  if (state === 'sending') return t('office.print.sending')
  if (state === 'sent') return t('office.print.sent')
  return state === 'offline' ? t('office.print.offline') : t('office.print.failed')
}

defineExpose({ open: () => sheet.value?.open() })
</script>

<template>
  <SheetDialog ref="sheet" :title="t('office.invoice.printNumber', { number })">
    <div class="px-4 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
      <button v-if="desk" type="button" :class="choice" @click="local">
        <AppIcon name="printer" :size="20" />
        <span>{{ t('office.print.local') }}</span>
      </button>
      <a v-else :href="url" target="_blank" rel="noopener" :class="choice" @click="sheet?.close()">
        <AppIcon name="printer" :size="20" />
        <span>{{ t('office.print.local') }}</span>
      </a>
      <h3 class="quiet-label mt-5">{{ t('office.print.remote') }}</h3>
      <ul class="mt-2 space-y-2">
        <li v-for="printer in printers" :key="printer.id">
          <button type="button" :class="choice" :disabled="states[printer.id] === 'sending' || states[printer.id] === 'sent'" @click="emit('remote', printer.id)">
            <AppIcon name="mail" :size="20" />
            <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">
              {{ printer.name }}
              <span v-if="printer.isDefault" class="block text-sm text-muted">{{ t('office.print.default') }}</span>
            </span>
          </button>
          <p
            v-if="states[printer.id]"
            class="mt-1 px-1 text-sm font-semibold"
            :class="states[printer.id] === 'failed' || states[printer.id] === 'offline' ? 'text-problem' : 'text-muted'"
            role="status"
          >
            {{ stateText(states[printer.id] ?? 'failed') }}
          </p>
        </li>
      </ul>
    </div>
  </SheetDialog>
</template>
