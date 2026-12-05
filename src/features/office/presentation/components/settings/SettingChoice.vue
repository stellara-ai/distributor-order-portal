<script setup lang="ts" generic="T extends string | number">
/** One choice among a few, all in view: the chosen one solid, as every choice in the app. Saves on tap. */
defineProps<{ options: { value: T; label: string; /** Shows the label in this font: a font to choose. */ font?: string }[]; value: T | undefined; label: string }>()
const emit = defineEmits<{ choose: [value: T] }>()
</script>

<template>
  <div class="flex flex-wrap gap-2" role="radiogroup" :aria-label="label">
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
