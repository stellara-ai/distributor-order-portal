<script setup lang="ts" generic="T extends string">
import PillTrack from '@/shared/PillTrack.vue'
import { pillActive, pillIdle, pillSegment } from '@/shared/pillTrack'

/**
 * Which state a brand sample shows (at rest, hovered, pressed, being typed in, with a mistake), so a
 * state can be seen without hovering or pressing. The app's sliding pill, as every choice of a view.
 */
defineProps<{ label: string; states: { value: T; label: string }[] }>()
const state = defineModel<T>({ required: true })
</script>

<template>
  <PillTrack class="max-w-96" :label="label" :count="states.length" :at="states.findIndex((one) => one.value === state)">
    <button
      v-for="one in states"
      :key="one.value"
      type="button"
      :class="[pillSegment, one.value === state ? pillActive : pillIdle]"
      :aria-pressed="one.value === state"
      @click="state = one.value"
    >
      {{ one.label }}
    </button>
  </PillTrack>
</template>
