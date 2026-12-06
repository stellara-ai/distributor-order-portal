<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { NeutralTone } from '@core/neutrals'
import type { SettingKey } from '@core/settings'
import type { SettingEdit } from '../../../model/settings'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'
import SettingText from './SettingText.vue'

/**
 * How the business's greys lean (owner, 2026-12-05): Auto, Plain, Warm, Cool, or Custom, which takes
 * the hue of any color the business picks. It saves on tap and the whole app changes at once.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()

const chosen = (): NeutralTone => (typeof props.get('brand.neutral') === 'string' ? (props.get('brand.neutral') as NeutralTone) : 'auto')
const save = (key: SettingKey, value: string) => emit('save', [{ key, value }])
/** A typed color as the settings keep it, `#` and lower case; the server refuses anything else. */
const pickGrey = (value: string) => {
  const typed = value.trim().toLowerCase()
  save('brand.greyColor', typed.startsWith('#') ? typed : `#${typed}`)
}
const greyColor = () => (typeof props.get('brand.greyColor') === 'string' ? (props.get('brand.greyColor') as string) : undefined)
</script>

<template>
  <SettingRow
    :label="t('businessSettings.brand.neutral')"
    :hint="t('businessSettings.brand.neutralHint')"
    for-id="brand-grey-color"
    :saved="saved === 'brand.neutral' || saved === 'brand.greyColor'"
    :error="errors['brand.neutral'] ?? errors['brand.greyColor']"
  >
    <SettingChoice
      :label="t('businessSettings.brand.neutral')"
      :options="[
        { value: 'auto', label: t('businessSettings.brand.neutrals.auto') },
        { value: 'plain', label: t('businessSettings.brand.neutrals.plain') },
        { value: 'warm', label: t('businessSettings.brand.neutrals.warm') },
        { value: 'cool', label: t('businessSettings.brand.neutrals.cool') },
        { value: 'custom', label: t('businessSettings.brand.neutrals.custom') },
      ]"
      :value="chosen()"
      @choose="save('brand.neutral', $event)"
    />
    <template v-if="chosen() === 'custom'">
      <div class="mt-3 flex flex-wrap items-center gap-3">
        <input
          type="color"
          class="size-12 shrink-0 cursor-pointer rounded-lg border border-edge bg-chosen p-1"
          :value="greyColor() ?? '#86868b'"
          :aria-label="t('businessSettings.brand.greyColor')"
          @change="pickGrey(($event.target as HTMLInputElement).value)"
        />
        <SettingText id="brand-grey-color" class="max-w-36" :value="greyColor() ?? ''" placeholder="#86868b" @save="pickGrey($event)" />
      </div>
      <p class="mt-1.5 text-sm text-muted">{{ t('businessSettings.brand.greyColorHint') }}</p>
    </template>
  </SettingRow>
</template>
