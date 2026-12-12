<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import { sayTime } from './scheduleWords'

/**
 * A time picked from a list, a clock at its start, each said the way the person's language says a time: the one time
 * field of a desk's dialogs (a saved order's, a reminder's). Its width is the caller's.
 */
defineProps<{ times: string[] }>()
const at = defineModel<string>({ required: true })
const { locale } = useI18n()
</script>

<template>
  <span class="relative w-full">
    <AppIcon name="clock" :size="18" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
    <select v-model="at" class="h-11 w-full ui-field pr-3 pl-10 text-[0.9375rem]">
      <option v-for="time in times" :key="time" :value="time">{{ sayTime(time, locale) }}</option>
    </select>
  </span>
</template>
