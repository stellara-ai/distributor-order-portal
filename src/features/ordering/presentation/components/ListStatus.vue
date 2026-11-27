<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import SkeletonShapes from '@/shared/SkeletonShapes.vue'
import { useShownAfter } from '@/shared/useShownAfter'

/**
 * A list's place while it has nothing to show: rows shaped like the real ones once loading lasts a
 * quarter second, or a failure with a way to try again. A refresh that fails over a list already
 * shown is said by `RegionNotice` instead, and the list stays.
 */
const props = defineProps<{ failed: boolean }>()
const emit = defineEmits<{ retry: [] }>()

const { t } = useI18n()
const shown = useShownAfter(() => !props.failed)
</script>

<template>
  <div v-if="failed" class="px-4 py-10 text-center desk:px-0" role="alert">
    <AppIcon name="alert" class="mx-auto text-problem" :size="32" />
    <p class="mt-3 font-semibold">{{ t('order.loadFailed') }}</p>
    <button
      type="button"
      class="raised pressable mt-4 min-h-11 rounded-lg border border-key-edge bg-key px-5 font-normal hc:font-semibold active:bg-tap"
      @click="emit('retry')"
    >
      {{ t('common.retry') }}
    </button>
  </div>
  <div v-else role="status">
    <span class="sr-only">{{ t('common.loading') }}</span>
    <SkeletonShapes v-if="shown" :count="8" />
  </div>
</template>
