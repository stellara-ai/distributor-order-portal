<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'

import { printPdf } from '@/shared/printPdf'
import { useDesk } from '@/shared/useDesk'
import PrintDialog from '../components/PrintDialog.vue'
import { usePrinting } from './usePrinting'

/**
 * Printing the open order's invoice, by `press`: from Print beside the invoice on a desk, from the
 * printer in the bottom toolbar on a phone. With printers to send it to, it asks where. With none,
 * a desk prints here at once; a phone opens the invoice in its own viewer, which prints every page
 * (inside a page it would print only the first).
 */
const props = defineProps<{ reference: string; number: string; url: string }>()

const desk = useDesk()
const dialog = useTemplateRef('dialog')
const printing = usePrinting(computed(() => props.reference))

function press() {
  if (printing.printers.value.length === 0) {
    if (desk.value) printPdf(props.url)
    else window.open(props.url, '_blank', 'noopener')
    return
  }
  printing.start()
  dialog.value?.open()
}

defineExpose({ press })
</script>

<template>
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
