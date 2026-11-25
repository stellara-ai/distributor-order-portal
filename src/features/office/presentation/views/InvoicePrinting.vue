<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import { printPdf } from '@/shared/printPdf'
import { useDesk } from '@/shared/useDesk'
import PrintDialog from '../components/PrintDialog.vue'
import { usePrinting } from './usePrinting'

/**
 * Printing the open order's invoice. With printers to send it to, pressing asks where;
 * with none, it prints here at once. On a phone this is the printer icon in the bar; a desk
 * has Print beside the invoice, which calls `press`.
 */
const props = defineProps<{ reference: string; number: string; url: string; icon?: boolean }>()

const { t } = useI18n()
const desk = useDesk()
const dialog = useTemplateRef('dialog')
const printing = usePrinting(computed(() => props.reference))
const iconClass = 'pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press'

function press() {
  if (printing.printers.value.length === 0) return printPdf(props.url)
  printing.start()
  dialog.value?.open()
}

defineExpose({ press })
</script>

<template>
  <template v-if="icon">
    <button v-if="printing.printers.value.length > 0" type="button" :class="iconClass" :aria-label="t('office.invoice.printNumber', { number })" aria-haspopup="dialog" @click="press">
      <AppIcon name="printer" :size="22" />
    </button>
    <!-- A phone prints from its own viewer: inside a page it would print only the first copy. -->
    <a v-else :href="url" target="_blank" rel="noopener" :class="iconClass" :aria-label="t('office.invoice.printNumber', { number })">
      <AppIcon name="printer" :size="22" />
    </a>
  </template>
  <PrintDialog
    ref="dialog"
    :number="number"
    :url="url"
    :printers="printing.printers.value"
    :states="printing.states.value"
    :desk="desk"
    @local="printPdf(url)"
    @remote="printing.print"
  />
</template>
