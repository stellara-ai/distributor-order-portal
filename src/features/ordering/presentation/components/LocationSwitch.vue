<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import { useOrder } from '../views/useOrder'

/** The location being ordered for: a button that opens the choice when there is more than one. */
const emit = defineEmits<{ open: [] }>()

const { t } = useI18n()
const order = useOrder()
const canSwitch = computed(() => order.locations.value.length > 1)
</script>

<template>
  <button
    v-if="canSwitch"
    type="button"
    class="pressable flex min-h-11 min-w-0 items-center gap-1 rounded-lg px-2 text-left active:bg-bar-press"
    :aria-label="t('order.location.switch', { location: order.location.value?.name ?? '' })"
    @click="emit('open')"
  >
    <span class="truncate text-sm font-semibold">{{ order.location.value?.name }}</span>
    <AppIcon name="chevron-down" :size="18" class="shrink-0" />
  </button>
  <p v-else class="flex min-h-11 min-w-0 items-center truncate px-2 text-sm font-semibold">
    {{ order.location.value?.name }}
  </p>
</template>
