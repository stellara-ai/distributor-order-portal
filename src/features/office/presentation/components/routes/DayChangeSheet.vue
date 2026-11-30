<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import SettingChoice from '../settings/SettingChoice.vue'

/**
 * A change for one day only: which day (today and the week ahead), and who drives the route that
 * day, or which route a kitchen goes on. The next day it is as usual again.
 */
const props = defineProps<{ title: string; choiceLabel: string; options: { value: string; label: string }[]; saving: boolean; error?: string }>()
const emit = defineEmits<{ save: [change: { day: string; value: string }] }>()
const { t, locale } = useI18n()
const sheet = useTemplateRef('sheet')

/** Today and the six days after it, as this device counts them. */
const days = computed(() =>
  Array.from({ length: 7 }, (_, ahead) => {
    const date = new Date()
    date.setDate(date.getDate() + ahead)
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    return { value: iso, label: new Intl.DateTimeFormat(locale.value, { weekday: 'short', day: 'numeric' }).format(date) }
  }),
)
const day = ref('')
const chosen = ref('')

function open() {
  day.value = days.value[0]?.value ?? ''
  chosen.value = props.options[0]?.value ?? ''
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })
</script>

<template>
  <SheetDialog ref="sheet" :title="title">
    <form class="space-y-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]" @submit.prevent="emit('save', { day, value: chosen })">
      <div>
        <p class="mb-1 font-semibold">{{ t('businessSettings.routes.day') }}</p>
        <SettingChoice :label="t('businessSettings.routes.day')" :options="days" :value="day" @choose="day = $event" />
      </div>
      <div>
        <p class="mb-1 font-semibold">{{ choiceLabel }}</p>
        <SettingChoice :label="choiceLabel" :options="options" :value="chosen" @choose="chosen = $event" />
      </div>
      <p v-if="error" class="text-sm font-semibold text-problem" role="alert">{{ error }}</p>
      <AsyncButton
        type="submit"
        class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60"
        :busy="saving"
        :disabled="!chosen"
        :label="t('businessSettings.routes.save')"
        :busy-label="t('common.saving')"
      />
    </form>
  </SheetDialog>
</template>
