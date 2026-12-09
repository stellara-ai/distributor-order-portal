<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * Offered once the location has sent much the same order again and again: keep it as a favorite, to use
 * again in one tap. It names the order's first products, so the person knows which order is meant.
 */
defineProps<{ times: number; names: string[]; more: number; saving: boolean }>()
const emit = defineEmits<{ accept: []; close: [] }>()

const { t } = useI18n()
</script>

<template>
  <section class="ui-card mx-3 mt-2 flex flex-col gap-3 rounded-lg p-3 max-sm:mx-1.5 sm:mx-0" :aria-label="t('favorites.suggestTitle')">
    <div class="flex items-start gap-2">
      <AppIcon name="star" :size="20" class="mt-0.5 shrink-0 text-brand-text" />
      <div class="min-w-0">
        <p>{{ t('favorites.suggest', { times }) }}</p>
        <p class="mt-0.5 text-sm text-muted [overflow-wrap:anywhere]">
          {{ more > 0 ? t('favorites.suggestProductsMore', { names: names.join(', '), more }) : names.join(', ') }}
        </p>
      </div>
    </div>
    <div class="grid grid-cols-2 gap-2 @max-[17rem]/app:grid-cols-1">
      <button type="button" class="raised pressable min-h-12 rounded-lg bg-brand px-3 font-semibold text-on-brand active:bg-brand-press disabled:opacity-60" :disabled="saving" @click="emit('accept')">
        {{ t('favorites.suggestYes') }}
      </button>
      <button type="button" class="raised pressable min-h-12 rounded-lg border border-key-edge bg-key px-3 font-semibold active:bg-tap" @click="emit('close')">
        {{ t('favorites.offerNo') }}
      </button>
    </div>
  </section>
</template>
