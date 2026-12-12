<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import ProductThumb from '@/shared/ProductThumb.vue'
import type { FavoriteShown } from './FavoriteSheet.vue'

/**
 * A saved order's products in a wide dialog: photo, name, pack under it, and how many at the end. The
 * first six, the rest one tap away, so a long list never buries the history under it. A product
 * without a photo keeps the photo's room, empty, so names line up; none has photos, no room is kept.
 */
const props = defineProps<{ lines: FavoriteShown['lines']; missing: number; headingId: string }>()

const FIRST = 6
const { t } = useI18n()
const all = ref(false)
const shown = computed(() => (all.value ? props.lines : props.lines.slice(0, FIRST)))
const photos = computed(() => props.lines.some((line) => line.photo))
</script>

<template>
  <section :aria-labelledby="headingId">
    <h3 :id="headingId" class="flex items-center gap-2 text-[1.0625rem] font-medium">
      <AppIcon name="box" :size="20" class="shrink-0 text-muted" />
      {{ t('favorites.dialog.products') }}
      <span class="font-normal text-muted">{{ t('favorites.dialog.count', { n: lines.length }) }}</span>
    </h3>
    <ul class="mt-3 flex flex-col gap-3">
      <li v-for="line in shown" :key="line.id" class="flex items-center gap-3">
        <ProductThumb v-if="line.photo" :src="line.photo" size="lg" />
        <span v-else-if="photos" class="size-11 shrink-0" aria-hidden="true" />
        <span class="min-w-0 flex-1">
          <span class="block text-sm font-medium [overflow-wrap:anywhere] hc:font-semibold">{{ line.name }}</span>
          <span v-if="line.unit" class="block text-[0.8125rem] text-muted [overflow-wrap:anywhere]">{{ line.unit }}</span>
        </span>
        <span class="tabular shrink-0 text-[0.9375rem] font-medium">{{ t('favorites.dialog.times', { n: line.quantity }) }}</span>
      </li>
    </ul>
    <button
      v-if="lines.length > FIRST"
      type="button"
      class="pressable -mx-1 mt-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-sm font-medium text-brand-text active:bg-tap"
      :aria-expanded="all"
      @click="all = !all"
    >
      {{ all ? t('favorites.dialog.fewer') : t('favorites.dialog.allProducts', { n: lines.length }) }}
      <AppIcon name="chevron-down" :size="16" class="transition-transform duration-150 motion-reduce:transition-none" :class="{ 'rotate-180': all }" />
    </button>
    <p v-if="missing > 0" class="mt-2 text-[0.8125rem] text-muted">{{ t('favorites.missing', missing) }}</p>
  </section>
</template>
