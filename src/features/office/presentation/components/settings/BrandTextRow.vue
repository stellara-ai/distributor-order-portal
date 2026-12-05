<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { hardToRead, type TextChoice, textChoices, textOnChosen } from '@core/contrast'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'

/**
 * Words and icons on one of the business's colors (owner, 2026-12-05): worked out (Auto), or always
 * white or black, for a brand whose own buttons carry white text on a color that reads, by the
 * numbers, a little better in black. Saved on tap; says so when the choice is hard to read.
 */
const props = defineProps<{ label: string; fill: string; value: unknown; saved: boolean; error?: string }>()
const emit = defineEmits<{ choose: [value: TextChoice] }>()
const { t } = useI18n()

const chosen = computed<TextChoice>(() => ((textChoices as readonly unknown[]).includes(props.value) ? (props.value as TextChoice) : 'auto'))
const warning = computed(() => (hardToRead(textOnChosen(props.fill, chosen.value), props.fill) ? t('businessSettings.brand.textHard') : undefined))
</script>

<template>
  <SettingRow follow-up :label="label" :hint="t('businessSettings.brand.textHint')" :saved="saved" :error="error" :warning="warning">
    <SettingChoice
      :label="label"
      :options="[
        { value: 'auto', label: t('businessSettings.brand.texts.auto') },
        { value: 'white', label: t('businessSettings.brand.texts.white') },
        { value: 'black', label: t('businessSettings.brand.texts.black') },
      ]"
      :value="chosen"
      @choose="emit('choose', $event as TextChoice)"
    />
  </SettingRow>
</template>
