<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/** Takes one line out of the order: a quiet icon, a full-size target. */
defineProps<{ name: string }>()
const emit = defineEmits<{ remove: [] }>()

const { t } = useI18n()
</script>

<template>
  <button
    type="button"
    class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:text-problem active:bg-problem-tint active:text-problem"
    :aria-label="t('order.remove.label', { product: name })"
    @click="emit('remove')"
  >
    <AppIcon name="trash" :size="20" />
  </button>
</template>
