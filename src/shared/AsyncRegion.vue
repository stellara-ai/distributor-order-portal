<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from './AppIcon.vue'
import type { Region } from './region'
import SkeletonShapes from './SkeletonShapes.vue'
import { useShownAfter } from './useShownAfter'

/**
 * An area of a screen fed by queries, in its five states. Loading: shapes of what is coming, after
 * a quarter second. Error (nothing to show): why, with Try again. Stale (a refresh failed): the
 * data stays, under a strip that says so. Refreshing: the data, and "Updating…" only if it takes
 * over a second. Loaded: the data. The slot holds the screen's own empty and loaded states.
 */
const { region, shape = 'rows', count } = defineProps<{ region: Region; shape?: 'rows' | 'cards' | 'detail' | 'form'; count?: number }>()
const emit = defineEmits<{ retry: [] }>()
const { t } = useI18n()

const loading = useShownAfter(() => region.state === 'loading')
const updating = useShownAfter(() => region.refreshing, { delay: 1000 })
</script>

<template>
  <div v-if="region.state === 'loading'" role="status">
    <span class="sr-only">{{ t('common.loading') }}</span>
    <SkeletonShapes v-if="loading" :shape="shape" :count="count" />
  </div>
  <div v-else-if="region.state === 'error'" class="px-4 py-10 text-center" role="alert">
    <AppIcon name="alert" class="mx-auto text-problem" :size="32" />
    <p class="mt-3 font-semibold">{{ t('common.loadFailed') }}</p>
    <button type="button" class="raised pressable mt-4 min-h-11 rounded-lg border border-key-edge bg-key px-5 font-normal hc:font-semibold active:bg-tap" @click="emit('retry')">
      {{ t('common.retry') }}
    </button>
  </div>
  <div v-else class="relative">
    <div v-if="region.state === 'stale'" class="mb-2 flex items-center gap-2 rounded-lg bg-waiting-tint px-3 py-1.5 text-sm text-waiting" role="status">
      <AppIcon name="alert" :size="18" class="shrink-0" />
      <span class="min-w-0 flex-1">{{ t('common.couldNotRefresh') }}</span>
      <button type="button" class="pressable -my-1 min-h-11 shrink-0 rounded-lg px-2 font-semibold underline underline-offset-4 active:bg-tap" @click="emit('retry')">
        {{ t('common.retry') }}
      </button>
    </div>
    <p v-if="updating" class="ui-motion-enter pointer-events-none absolute top-1 right-2 z-10 rounded-full bg-chosen px-2.5 py-0.5 text-xs text-muted shadow-chosen" role="status">
      {{ t('common.updating') }}
    </p>
    <slot />
  </div>
</template>
