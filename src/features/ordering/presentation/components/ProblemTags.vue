<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import type { DoorTag } from '@/shared/orderTimeline'

/** What went wrong at the door, one short tag each, in the office's tag style; the details are at the end of the order. */
defineProps<{ problems: DoorTag[] }>()

const { t } = useI18n()

function label(problem: DoorTag): string {
  if (problem === 'short') return t('signing.problem.short')
  if (problem === 'damaged') return t('signing.problem.damaged')
  if (problem === 'unticked') return t('signing.problem.unticked')
  return problem === 'refused' ? t('signing.problem.refused') : t('order.timeline.notCheckedTag')
}
</script>

<template>
  <span v-if="problems.length > 0" class="inline-flex flex-wrap gap-1">
    <span
      v-for="problem in problems"
      :key="problem"
      class="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold whitespace-nowrap"
      :class="problem === 'notChecked' || problem === 'unticked' ? 'bg-waiting-tint text-waiting' : 'bg-problem-tint text-problem'"
    >
      <AppIcon name="alert" :size="14" class="shrink-0" />
      <span>{{ label(problem) }}</span>
    </span>
  </span>
</template>
