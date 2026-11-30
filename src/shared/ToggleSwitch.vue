<script setup lang="ts">
/**
 * The app's one on/off switch: a whole row pressed to flip it, its name, a line saying what it
 * does, and the switch at the end. Every setting turned on or off uses it (a role's permissions,
 * a product's traceability, a delivery time offered, the default printer). Several choices side by
 * side, such as days or channels, are chips instead. Off while saving, or when it cannot change.
 * `flush` drops the row's own side padding where it already sits in a padded list.
 */
withDefaults(defineProps<{ label: string; hint?: string; on: boolean; disabled?: boolean; flush?: boolean }>(), { hint: undefined, disabled: false, flush: false })
const emit = defineEmits<{ flip: [] }>()
</script>

<template>
  <button type="button" role="switch" class="pressable flex min-h-14 w-full items-center gap-3 py-2 text-left active:bg-tap disabled:opacity-60" :class="flush ? 'px-0' : 'px-3'" :aria-checked="on" :disabled="disabled" @click="emit('flip')">
    <span class="min-w-0 flex-1">
      <span class="block font-semibold [overflow-wrap:anywhere]">{{ label }}</span>
      <span v-if="hint" class="block text-sm text-muted [overflow-wrap:anywhere]">{{ hint }}</span>
    </span>
    <span class="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-150 motion-reduce:transition-none" :class="on ? 'bg-brand' : 'bg-track'" aria-hidden="true">
      <span class="size-5.5 rounded-full bg-white shadow transition-transform duration-150 motion-reduce:transition-none" :class="on ? 'translate-x-6' : 'translate-x-0.5'" />
    </span>
  </button>
</template>
