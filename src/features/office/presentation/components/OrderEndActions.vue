<script setup lang="ts">
/**
 * The order's last two actions, always in the same place: Void invoice (or Revise) and Cancel order.
 * One not possible now stays as a ghost, faded and not pressable, saying what comes first, so the
 * person sees where it is and the screen never shifts.
 */
defineProps<{
  /** Voiding its invoice, where the person may invoice: on once it is invoiced. */
  voiding?: { label: string; on: boolean }
  /** Canceling it, where the person may change orders: on unless invoiced; off, what comes first. */
  canceling?: { label: string; on: boolean; first?: string }
}>()
const emit = defineEmits<{ void: []; cancel: [] }>()
</script>

<template>
  <div v-if="voiding || canceling" class="mt-3 grid gap-1">
    <button
      v-if="voiding"
      type="button"
      class="pressable min-h-11 w-full rounded-lg font-semibold text-brand-text active:bg-tap disabled:opacity-40"
      :disabled="!voiding.on"
      @click="emit('void')"
    >
      {{ voiding.label }}
    </button>
    <button
      v-if="canceling"
      type="button"
      class="pressable flex min-h-11 w-full flex-col items-center justify-center rounded-lg py-1 text-problem active:bg-problem-tint disabled:opacity-40"
      :disabled="!canceling.on"
      @click="emit('cancel')"
    >
      <span class="font-semibold">{{ canceling.label }}</span>
      <span v-if="!canceling.on && canceling.first" class="text-sm text-muted">{{ canceling.first }}</span>
    </button>
  </div>
</template>
