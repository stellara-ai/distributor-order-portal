<script setup lang="ts">
/**
 * The order's one last action, never two: Cancel order before it is invoiced, Void invoice once it
 * is (its sheet may cancel the order too). None during the time to undo (Undo is in the bar), and
 * none once delivered or canceled.
 */
defineProps<{ action?: { kind: 'void' | 'cancel'; label: string } }>()
const emit = defineEmits<{ void: []; cancel: [] }>()
</script>

<template>
  <button
    v-if="action"
    type="button"
    class="pressable mt-3 min-h-11 w-full rounded-lg font-semibold"
    :class="action.kind === 'void' ? 'text-brand-text active:bg-tap' : 'text-problem active:bg-problem-tint'"
    @click="action.kind === 'void' ? emit('void') : emit('cancel')"
  >
    {{ action.label }}
  </button>
</template>
