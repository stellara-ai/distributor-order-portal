<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * One favorite as an order ticket on the Favorites tab: its name, when it goes, its first products and
 * the way to review it. The ⋯ opens its name and days. Ready to send, it also offers Not today.
 */
defineProps<{
  name: string
  ready: boolean
  /** Its days and time in the reader's words; none when it has no days or the business hides them. */
  schedule?: string
  /** It sends on its own on those days. */
  auto: boolean
  lines: { id: string; name: string; amount: string }[]
  /** Its products still listed beyond those shown. */
  more: number
  locked: boolean
}>()
const emit = defineEmits<{ review: []; skip: []; edit: [] }>()

const { t } = useI18n()
</script>

<template>
  <article class="raised flex h-full flex-col rounded-lg border bg-key" :class="ready ? 'border-brand-edge' : 'border-key-edge'">
    <div class="flex flex-col gap-1.5 border-b-2 border-dashed border-line px-4 pt-3 pb-3">
      <div class="flex items-start gap-2">
        <AppIcon name="star" :size="18" filled class="mt-0.5 shrink-0 text-brand-text" />
        <h3 class="min-w-0 flex-1 text-lg leading-snug font-semibold [overflow-wrap:anywhere]">{{ name }}</h3>
        <button
          type="button"
          class="pressable -mt-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-lg text-muted active:bg-tap"
          :aria-label="t('favorites.edit', { name })"
          :title="t('favorites.editShort')"
          @click="emit('edit')"
        >
          <AppIcon name="more" :size="20" />
        </button>
      </div>
      <p v-if="ready" class="text-sm font-semibold text-brand-text">{{ t('favorites.ready') }}</p>
      <p v-else-if="auto && schedule" class="flex items-center gap-1.5 self-start rounded-md bg-brand px-2 py-0.5 text-sm font-semibold text-on-brand">
        <AppIcon name="clock" :size="14" class="shrink-0" />
        <span>{{ t('favorites.auto.labelAt', { schedule }) }}</span>
      </p>
      <p v-else class="text-sm text-muted">{{ schedule ?? t('favorites.noDays') }}</p>
    </div>
    <ul class="flex flex-1 flex-col px-4 py-2" :aria-label="t('favorites.products', lines.length + more)">
      <li v-for="line in lines" :key="line.id" class="flex items-baseline justify-between gap-3 py-0.5">
        <span class="min-w-0 [overflow-wrap:anywhere]">{{ line.name }}</span>
        <span class="tabular shrink-0 text-muted">{{ line.amount }}</span>
      </li>
      <li v-if="more > 0" class="pt-0.5 text-sm text-muted">{{ t('favorites.moreProducts', more) }}</li>
    </ul>
    <div class="flex gap-2 px-4 pt-1 pb-4">
      <button
        type="button"
        class="raised pressable min-h-12 flex-1 rounded-lg bg-brand px-4 font-semibold text-on-brand active:bg-brand-press disabled:opacity-60"
        :disabled="locked || lines.length === 0"
        @click="emit('review')"
      >
        {{ ready ? t('favorites.checkAndSend') : t('favorites.review') }}
      </button>
      <button v-if="ready" type="button" class="raised pressable min-h-12 rounded-lg border border-key-edge bg-ground px-4 font-semibold active:bg-tap" @click="emit('skip')">
        {{ t('favorites.notToday') }}
      </button>
    </div>
  </article>
</template>
