<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { Thousandths } from '@core/money'

import type { OfficeRequest } from '../../model'
import NumberPad from '@/shared/NumberPad.vue'
import { typesIn } from '@/shared/pointer'
import QuantityControl from './QuantityControl.vue'
import RemoveButton from './RemoveButton.vue'

/** Something asked of the office that is not in the catalog. It has a quantity but never a price here. */
const props = defineProps<{
  request: OfficeRequest
  editing: boolean
  /** The order cannot change; the frame above says why. */
  locked: boolean
  /** Why it cannot be changed here: the office changed it. */
  heldNote?: string
  /** On Review: one tap takes it out of the order. */
  removable?: boolean
}>()
const emit = defineEmits<{ change: [quantity: Thousandths]; edit: []; close: []; remove: [] }>()

const { t } = useI18n()

function toggleEditing() {
  if (props.editing) emit('close')
  else emit('edit')
}
</script>

<template>
  <li class="border-b border-line px-4 py-1 max-sm:px-2.5 sm:py-2 desk:px-3" :class="editing ? 'bg-brand-tint' : 'bg-ground'">
    <div class="grid grid-cols-[minmax(0,1fr)_9rem] items-center gap-x-2">
      <div class="flex min-w-0 items-center gap-2 py-1">
        <div class="min-w-0 flex-1">
          <p class="font-semibold [overflow-wrap:anywhere]">{{ request.text }}</p>
          <p v-if="heldNote" class="text-sm font-semibold text-waiting">{{ heldNote }}</p>
          <p v-else class="text-sm text-muted">{{ t('order.request.notPriced') }}</p>
        </div>
        <RemoveButton v-if="removable" class="-my-1.5 -mr-1" :name="request.text" @remove="emit('remove')" />
      </div>
      <QuantityControl
        :quantity="request.quantity"
        :label="request.text"
        :editing="editing"
        :locked="locked || !!heldNote"
        @change="emit('change', $event)"
        @type="toggleEditing"
      />
    </div>
    <NumberPad
      v-if="editing && !heldNote && !typesIn"
      :value="Math.round(request.quantity / 1000)"
      @change="emit('change', $event * 1000)"
      class="mt-2 scroll-mt-16 scroll-mb-[var(--order-bar-room,9rem)] pointer-fine:hidden sm:ml-auto sm:max-w-80 desk:scroll-mb-6"
      @done="emit('close')"
      @cancel="emit('close')"
    />
  </li>
</template>
