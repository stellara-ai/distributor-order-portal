<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from './AppIcon.vue'
import SheetDialog from './SheetDialog.vue'

/** On an iPhone or iPad, installing is done through Share: the two steps, each with the button to look for. */
const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const steps = computed(() => [
  { icon: 'share' as const, text: t('install.share') },
  { icon: 'plus' as const, text: t('install.add') },
])
defineExpose({ open: () => sheet.value?.open() })
</script>

<template>
  <SheetDialog ref="sheet" :title="t('install.title')">
    <ol class="space-y-3 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
      <li v-for="(step, index) in steps" :key="step.icon" class="flex items-center gap-3 rounded-lg bg-well px-4 py-3">
        <span class="tabular flex size-8 shrink-0 items-center justify-center rounded-full bg-brand font-bold text-on-brand">{{ index + 1 }}</span>
        <span class="flex-1">{{ step.text }}</span>
        <AppIcon :name="step.icon" class="text-brand-text" />
      </li>
    </ol>
  </SheetDialog>
</template>
