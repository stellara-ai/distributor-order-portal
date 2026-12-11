<script setup lang="ts">
import AppIcon, { type IconName } from './AppIcon.vue'
import AsyncButton from './AsyncButton.vue'

/**
 * One action at the end of a `TopBanner`, as a round icon only (owner, 2026-12-12), each icon with one
 * meaning everywhere: yes (a check), no (an x), edit (a pencil), remove (a bin). Its words are said
 * to screen readers and shown as a tooltip with a mouse. Yes is filled with the main color.
 */
const { kind, label, busy = false, disabled = false } = defineProps<{
  kind: 'yes' | 'no' | 'edit' | 'remove'
  label: string
  busy?: boolean
  disabled?: boolean
}>()
const emit = defineEmits<{ press: [] }>()

const icons: Record<typeof kind, IconName> = { yes: 'check', no: 'close', edit: 'edit', remove: 'trash' }
</script>

<template>
  <AsyncButton
    icon-only
    :busy="busy"
    :disabled="disabled"
    :label="label"
    :title="label"
    class="pressable grid size-11 shrink-0 place-items-center rounded-full disabled:opacity-50"
    :class="kind === 'yes' ? 'bg-brand text-on-brand active:bg-brand-press' : 'hover:bg-ink/8 active:bg-ink/12'"
    @click="emit('press')"
  >
    <AppIcon :name="icons[kind]" :size="20" />
  </AsyncButton>
</template>
