<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/** Loading rows shaped like the real ones, or a failure with a way to try again. */
defineProps<{ failed: boolean }>()
const emit = defineEmits<{ retry: [] }>()

const { t } = useI18n()
const placeholders = 8
</script>

<template>
  <div v-if="failed" class="px-4 py-10 text-center desk:px-0" role="alert">
    <AppIcon name="alert" class="mx-auto text-problem" :size="32" />
    <p class="mt-3 font-semibold">{{ t('order.loadFailed') }}</p>
    <button
      type="button"
      class="raised pressable mt-4 h-11 rounded-lg border border-key-edge bg-key px-5 font-normal hc:font-semibold active:bg-tap"
      @click="emit('retry')"
    >
      {{ t('order.retry') }}
    </button>
  </div>
  <ul v-else aria-hidden="true">
    <li v-for="row in placeholders" :key="row" class="flex min-h-15 items-center gap-3 border-b border-line px-4 desk:px-3">
      <span class="h-4 flex-1 animate-pulse rounded-lg bg-well motion-reduce:animate-none" />
      <span class="h-11 w-36 animate-pulse rounded-lg bg-well motion-reduce:animate-none" />
    </li>
  </ul>
</template>
