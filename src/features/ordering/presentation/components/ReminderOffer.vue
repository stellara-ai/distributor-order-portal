<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/** Offered once the location's orders show its usual days: a reminder on those days, turned on with one tap. */
defineProps<{ days: string; at: string; saving: boolean }>()
const emit = defineEmits<{ accept: []; change: []; close: [] }>()

const { t } = useI18n()
</script>

<template>
  <section class="ui-card mx-3 mt-2 flex flex-col gap-3 rounded-lg p-3 max-sm:mx-1.5 sm:mx-0" :aria-label="t('favorites.reminderTitle')">
    <p class="flex items-start gap-2">
      <AppIcon name="bell" :size="20" class="mt-0.5 text-brand-text" />
      <span>{{ t('favorites.offer', { days, at }) }}</span>
    </p>
    <div class="grid grid-cols-2 gap-2 @max-[17rem]/app:grid-cols-1">
      <button type="button" class="raised pressable min-h-12 rounded-lg bg-brand px-3 font-semibold text-on-brand active:bg-brand-press disabled:opacity-60" :disabled="saving" @click="emit('accept')">
        {{ t('favorites.offerYes') }}
      </button>
      <button type="button" class="raised pressable min-h-12 rounded-lg border border-key-edge bg-key px-3 font-semibold active:bg-tap" @click="emit('close')">
        {{ t('favorites.offerNo') }}
      </button>
    </div>
    <button type="button" class="pressable -mt-1 min-h-11 self-start rounded-lg px-1 text-sm font-semibold text-brand-text active:bg-tap" @click="emit('change')">
      {{ t('favorites.offerChange') }}
    </button>
  </section>
</template>
