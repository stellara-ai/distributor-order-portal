<script setup lang="ts" generic="T extends string | number">
import { computed } from 'vue'

import PillTrack from '@/shared/PillTrack.vue'
import { pillActive, pillIdle, pillSegment } from '@/shared/pillTrack'

/**
 * One choice among a few, all in view, saved on tap. Up to five short words sit in the app's sliding
 * pill (owner, 2026-12-06), one row that never wraps; more, longer names (a list's, a person's), or
 * choices shown in their own font, stay chips, the chosen one solid. A choice among the business's
 * own records that can grow, its roles, is a select list instead.
 */
const props = defineProps<{ options: { value: T; label: string; /** Shows the label in this font: a font to choose. */ font?: string }[]; value: T | undefined; label: string }>()
const emit = defineEmits<{ choose: [value: T] }>()
const MOST_IN_TRACK = 5
/** The longest word a part of the track holds on a phone without breaking: "Underlined", "Neutros". */
const LONGEST_IN_TRACK = 11
const inTrack = computed(() => props.options.length <= MOST_IN_TRACK && props.options.every((option) => !option.font && [...option.label].length <= LONGEST_IN_TRACK))
/** None chosen yet, none looks chosen. */
const at = computed(() => props.options.findIndex((option) => option.value === props.value))
</script>

<template>
  <div v-if="inTrack" role="radiogroup" :aria-label="label">
    <PillTrack :count="options.length" :at="at">
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        role="radio"
        :aria-checked="option.value === value"
        :class="[pillSegment, option.value === value ? pillActive : pillIdle]"
        @click="option.value !== value && emit('choose', option.value)"
      >
        {{ option.label }}
      </button>
    </PillTrack>
  </div>
  <div v-else class="flex flex-wrap gap-2" role="radiogroup" :aria-label="label">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      role="radio"
      :aria-checked="option.value === value"
      class="pressable min-h-11 min-w-11 rounded-lg px-3 font-semibold"
      :class="option.value === value ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap'"
      :style="option.font ? { fontFamily: option.font } : undefined"
      @click="option.value !== value && emit('choose', option.value)"
    >
      {{ option.label }}
    </button>
  </div>
</template>
