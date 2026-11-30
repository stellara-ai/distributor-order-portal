<script setup lang="ts">
/** One permission of a role: its name, a line saying what it allows, and its switch. Off while saving, or for a role that cannot change. */
defineProps<{ label: string; hint?: string; on: boolean; disabled?: boolean }>()
const emit = defineEmits<{ flip: [] }>()
</script>

<template>
  <button type="button" role="switch" class="pressable flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left active:bg-tap disabled:opacity-60" :aria-checked="on" :disabled="disabled" @click="emit('flip')">
    <span class="min-w-0 flex-1">
      <span class="block font-semibold [overflow-wrap:anywhere]">{{ label }}</span>
      <span v-if="hint" class="block text-sm text-muted [overflow-wrap:anywhere]">{{ hint }}</span>
    </span>
    <span class="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-150" :class="on ? 'bg-brand' : 'bg-track'" aria-hidden="true">
      <span class="size-5.5 rounded-full bg-white shadow transition-transform duration-150 motion-reduce:transition-none" :class="on ? 'translate-x-6' : 'translate-x-0.5'" />
    </span>
  </button>
</template>
