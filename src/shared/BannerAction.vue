<script setup lang="ts">
import AppIcon, { type IconName } from './AppIcon.vue'
import AsyncButton from './AsyncButton.vue'

/**
 * One round icon action, at the end of a `TopBanner` or at the foot of a picture card (owner,
 * 2026-12-12), each icon with one meaning and one color everywhere: use (a cart, the main color,
 * filled), yes (a check, green, filled), edit (a pencil, a tint of the main color), remove (a bin,
 * a red tint), no (an x, grey). Its words are said to screen readers and shown as a tooltip with a mouse.
 */
const { kind, label, busy = false, disabled = false } = defineProps<{
  kind: 'use' | 'yes' | 'no' | 'edit' | 'remove'
  label: string
  busy?: boolean
  disabled?: boolean
}>()
const emit = defineEmits<{ press: [] }>()

const icons: Record<typeof kind, IconName> = { use: 'crate', yes: 'check', no: 'close', edit: 'edit', remove: 'trash' }
/** Tints are see-through, so they show on a card and on a tinted banner alike. */
const looks: Record<typeof kind, string> = {
  use: 'raised bg-brand text-on-brand hover:bg-brand-hover active:bg-brand-press',
  yes: 'raised bg-ok text-ground hover:brightness-110',
  edit: 'bg-brand/14 text-brand-text hover:bg-brand/20 active:bg-brand/26',
  remove: 'bg-problem/12 text-problem hover:bg-problem/18 active:bg-problem/24',
  no: 'bg-ink/7 text-muted hover:bg-ink/11 active:bg-ink/15',
}
</script>

<template>
  <AsyncButton
    icon-only
    :busy="busy"
    :disabled="disabled"
    :label="label"
    :title="label"
    class="pressable grid size-11 shrink-0 place-items-center rounded-full transition-colors disabled:opacity-50"
    :class="looks[kind]"
    @click="emit('press')"
  >
    <AppIcon :name="icons[kind]" :size="20" />
  </AsyncButton>
</template>
