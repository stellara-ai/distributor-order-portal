<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { ProductLook } from '@/shared/preferences'
import AppIcon from '@/shared/AppIcon.vue'
import PillTrack from '@/shared/PillTrack.vue'
import { pillActive, pillIdle, pillSegment } from '@/shared/pillTrack'

/**
 * Products as rows or as large photos, on a tablet or computer. Icons only, a choice everyone knows by them
 * (owner, 2026-12-10: the search beside it needs the room); each keeps its word as a tooltip and for screen readers.
 */
const look = defineModel<ProductLook>({ required: true })
const { t } = useI18n()
const looks = computed(() => [
  { id: 'list' as const, icon: 'list' as const, word: t('order.look.list') },
  { id: 'pictures' as const, icon: 'grid' as const, word: t('order.look.pictures') },
])
</script>

<template>
  <PillTrack :label="t('order.look.label')" :second="look === 'pictures'" quiet class="shrink-0">
    <button
      v-for="each in looks"
      :key="each.id"
      type="button"
      :class="[pillSegment, look === each.id ? [pillActive, 'desk:text-brand-text'] : [pillIdle, 'desk:text-muted desk:hover:text-ink']]"
      class="min-w-11 gap-1.5 desk:min-h-[2.125rem] desk:min-w-10 desk:[&>svg]:size-[1.125rem]"
      :aria-pressed="look === each.id"
      :title="each.word"
      @click="look = each.id"
    >
      <AppIcon :name="each.icon" :size="20" class="shrink-0" />
      <span class="sr-only">{{ each.word }}</span>
    </button>
  </PillTrack>
</template>
