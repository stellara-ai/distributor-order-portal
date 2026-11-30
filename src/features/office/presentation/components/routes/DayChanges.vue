<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/** A route's changes for one day, from today on, each said in words with Undo beside it. */
defineProps<{ changes: { key: string; day: string; said: string }[]; busy: boolean }>()
const emit = defineEmits<{ undo: [key: string] }>()
const { t } = useI18n()
</script>

<template>
  <ul v-if="changes.length > 0" class="divide-y divide-line rounded-lg border border-line">
    <li v-for="change in changes" :key="change.key" class="flex min-h-12 items-center gap-3 px-3 py-1.5">
      <span class="tabular w-16 shrink-0 text-sm font-semibold text-muted">{{ change.day }}</span>
      <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ change.said }}</span>
      <button type="button" class="pressable min-h-11 shrink-0 rounded-lg px-3 font-semibold text-secondary-text active:bg-tap disabled:opacity-60" :disabled="busy" @click="emit('undo', change.key)">
        {{ t('businessSettings.routes.takeBack') }}
      </button>
    </li>
  </ul>
</template>
