<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { type CheckedAddress, linesOf } from '@core/address'
import SheetDialog from '@/shared/SheetDialog.vue'
import GoogleMapsCredit from './GoogleMapsCredit.vue'

/**
 * Google's form of a typed address beside what was typed, the office picking one; or, when Google
 * could not find it, keeping it as typed or going back to edit it. Closing it goes back to edit.
 */
export type Choice = { lines: string[]; place: CheckedAddress | null } | null

const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const typed = ref<string[]>([])
const suggested = ref<CheckedAddress | null>(null)
let answer: ((choice: Choice) => void) | undefined

function settle(choice: Choice) {
  const given = answer
  answer = undefined
  sheet.value?.close()
  given?.(choice)
}

/** Shows the choice and waits for it. */
function ask(lines: string[], suggestion: CheckedAddress | null): Promise<Choice> {
  typed.value = lines
  suggested.value = suggestion
  sheet.value?.open()
  return new Promise((resolve) => (answer = resolve))
}
defineExpose({ ask })

const card = 'pressable flex min-h-14 w-full flex-col rounded-lg border px-4 py-3 text-left'
</script>

<template>
  <SheetDialog ref="sheet" :title="t('address.compareTitle')" @close="settle(null)">
    <div class="space-y-3 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
      <template v-if="suggested">
        <button type="button" :class="[card, 'ui-chosen-card border-brand-edge active:bg-brand-tint']" @click="settle({ lines: linesOf(suggested), place: suggested })">
          <span class="flex items-baseline justify-between gap-3 text-sm">
            <span class="font-semibold text-brand-text">{{ t('address.suggested') }}</span>
            <GoogleMapsCredit />
          </span>
          <span v-for="line in linesOf(suggested)" :key="line" class="block text-lg [overflow-wrap:anywhere]">{{ line }}</span>
        </button>
        <button type="button" :class="[card, 'border-edge bg-chosen active:bg-tap']" @click="settle({ lines: typed, place: null })">
          <span class="text-sm font-semibold text-muted">{{ t('address.asTyped') }}</span>
          <span v-for="(line, index) in typed" :key="index" class="block text-lg [overflow-wrap:anywhere]">{{ line }}</span>
        </button>
      </template>
      <template v-else>
        <p class="font-semibold">{{ t('address.notFound') }}</p>
        <p class="text-lg">
          <span v-for="(line, index) in typed" :key="index" class="block [overflow-wrap:anywhere]">{{ line }}</span>
        </p>
        <div class="grid grid-cols-2 gap-2 pt-2">
          <button type="button" class="pressable min-h-12 rounded-lg border border-edge bg-chosen font-semibold active:bg-tap" @click="settle(null)">{{ t('address.edit') }}</button>
          <button type="button" class="raised pressable min-h-12 rounded-lg bg-brand font-semibold text-on-brand active:bg-brand-press" @click="settle({ lines: typed, place: null })">{{ t('address.keep') }}</button>
        </div>
      </template>
    </div>
  </SheetDialog>
</template>
