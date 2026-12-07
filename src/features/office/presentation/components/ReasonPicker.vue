<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { OTHER } from './reasonPick'

/**
 * Why, as Cancel order and Void invoice ask it (owner, 2026-12-06): the business's own reasons, then
 * Other, which opens a field for its own words. Tapping the chosen one again lets it go.
 */
const props = defineProps<{ reasons: readonly string[]; /** Names the field for a screen reader. */ label: string; maxlength: number }>()
const picked = defineModel<string>('picked', { required: true })
const typed = defineModel<string>('typed', { required: true })
const emit = defineEmits<{ input: [] }>()
const { t } = useI18n()
const field = useTemplateRef('field')

async function pick(said: string) {
  picked.value = picked.value === said ? '' : said
  emit('input')
  if (picked.value === OTHER) {
    await nextTick()
    field.value?.focus()
  }
}
const chip = (on: boolean) => (on ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap')
</script>

<template>
  <div class="mt-3 flex flex-wrap gap-2" data-vaul-no-drag>
    <button
      v-for="said in props.reasons"
      :key="said"
      type="button"
      class="pressable min-h-11 rounded-lg px-3 font-semibold [overflow-wrap:anywhere]"
      :class="chip(picked === said)"
      :aria-pressed="picked === said"
      @click="pick(said)"
    >
      {{ said }}
    </button>
    <button type="button" class="pressable min-h-11 rounded-lg px-3 font-semibold" :class="chip(picked === OTHER)" :aria-pressed="picked === OTHER" @click="pick(OTHER)">
      {{ t('office.businessCancel.reasons.other') }}
    </button>
  </div>
  <label v-if="picked === OTHER" class="mt-3 block" data-vaul-no-drag>
    <span class="sr-only">{{ label }}</span>
    <input ref="field" v-model="typed" :placeholder="t('office.businessCancel.otherPlaceholder')" class="h-12 w-full ui-field px-3 text-base" :maxlength="maxlength" autocomplete="off" @input="emit('input')" />
  </label>
</template>
