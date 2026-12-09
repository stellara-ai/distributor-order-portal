<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * A favorite ready to send today, above the list: check and send it, or set it aside for the day.
 * One at a time; how many more are ready is said under it.
 */
defineProps<{ name: string; more: number; locked: boolean }>()
const emit = defineEmits<{ use: []; skip: []; open: [] }>()

const { t } = useI18n()
</script>

<template>
  <section class="mx-3 mt-2 flex flex-col gap-3 rounded-lg border border-brand-edge bg-chosen p-3 max-sm:mx-1.5 sm:mx-0" :aria-label="t('favorites.ready')">
    <p class="flex items-start gap-2">
      <AppIcon name="star" :size="20" filled class="mt-0.5 shrink-0 text-brand-text" />
      <span class="min-w-0 [overflow-wrap:anywhere]">
        <button type="button" class="pressable -mx-1 rounded px-1 text-left font-semibold underline-offset-4 hover:underline active:bg-brand-tint" @click="emit('open')">
          {{ t('favorites.readyBanner', { name }) }}
        </button>
        <span v-if="more > 0" class="block text-sm text-muted">{{ t('favorites.readyMore', more) }}</span>
      </span>
    </p>
    <div class="grid grid-cols-2 gap-2 @max-[17rem]/app:grid-cols-1">
      <button
        type="button"
        class="raised pressable min-h-12 rounded-lg bg-brand px-3 font-semibold text-on-brand active:bg-brand-press disabled:opacity-60"
        :disabled="locked"
        @click="emit('use')"
      >
        {{ t('favorites.checkAndSend') }}
      </button>
      <button type="button" class="raised pressable min-h-12 rounded-lg border border-key-edge bg-key px-3 font-semibold active:bg-tap" @click="emit('skip')">
        {{ t('favorites.notToday') }}
      </button>
    </div>
  </section>
</template>
