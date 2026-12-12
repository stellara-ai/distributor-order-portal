<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import MoreMenu from '@/shared/MoreMenu.vue'

/**
 * The order's one last action, never two, on a desk under ⋯ beside its name: Cancel order before it is
 * invoiced (in red), Void invoice once it is (its sheet may cancel the order too). Each asks in its own
 * sheet. None during the time to undo (Undo is in the bar), and none once delivered or canceled: then
 * ⋯ is not shown. A phone has the same action under Actions in its bar.
 */
const props = defineProps<{ action?: { kind: 'void' | 'cancel'; label: string } }>()
const emit = defineEmits<{ void: []; cancel: [] }>()
const { t } = useI18n()

const items = computed(() =>
  props.action ? [{ id: props.action.kind, label: props.action.label, icon: props.action.kind === 'void' ? ('receipt' as const) : ('close' as const), danger: props.action.kind === 'cancel' }] : [],
)
</script>

<template>
  <MoreMenu :label="t('office.moreActions')" :items="items" @choose="(id) => (id === 'void' ? emit('void') : emit('cancel'))" />
</template>
