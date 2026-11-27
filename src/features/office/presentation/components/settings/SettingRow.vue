<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * One setting: its name (and a one-line hint where it is not obvious) on the left, its control on
 * the right; on a narrow screen the control drops under the name. A quiet "Saved" shows after a
 * save, and a warning (saved, but worth changing) under it. A follow-up of another setting sits
 * indented under it.
 */
defineProps<{ label: string; hint?: string; saved?: boolean; error?: string; warning?: string; followUp?: boolean; forId?: string }>()
const { t } = useI18n()
</script>

<template>
  <div class="grid gap-x-6 gap-y-2 px-4 py-3.5 @min-[34rem]/settings:grid-cols-[minmax(10rem,14rem)_minmax(0,1fr)]" :class="followUp ? 'pl-8' : ''">
    <div class="min-w-0 pt-2">
      <component :is="forId ? 'label' : 'p'" :for="forId" class="block font-semibold">{{ label }}</component>
      <p v-if="hint" class="mt-0.5 text-sm text-muted">{{ hint }}</p>
    </div>
    <div class="min-w-0">
      <slot />
      <p v-if="error" class="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-problem" role="alert">
        <AppIcon name="alert" :size="16" />{{ error }}
      </p>
      <p v-else-if="saved" class="ui-motion-enter mt-1.5 flex items-center gap-1.5 text-sm text-ok" role="status">
        <AppIcon name="check" :size="16" />{{ t('businessSettings.saved') }}
      </p>
      <p v-if="warning && !error" class="mt-1.5 flex items-start gap-1.5 text-sm text-waiting" role="status">
        <AppIcon name="alert" :size="16" class="mt-px shrink-0" />{{ warning }}
      </p>
    </div>
  </div>
</template>
