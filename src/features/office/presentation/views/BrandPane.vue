<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { appShortName } from '@core/installName'
import { RefusedError } from '@core/orderInput'
import type { SettingKey } from '@core/settings'
import { useBrandImage, useBrandImageUrl } from '../../data/queries'
import type { SettingEdit } from '../../model/settings'
import BrandPreview from '../components/settings/BrandPreview.vue'
import ImageSlot from '../components/settings/ImageSlot.vue'
import SettingRow from '../components/settings/SettingRow.vue'
import SettingText from '../components/settings/SettingText.vue'

/**
 * The business's look: its two colours, previewed as its people will see them, and its logo,
 * wordmark and app icon. The app never shows a logo in the top bar; the logo is for invoices and
 * the sign-in page, the icon for the phone's home screen.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()
const upload = useBrandImage()
const imageUrl = useBrandImageUrl()
const uploading = ref<'logo' | 'wordmark' | 'icon'>()
const imageError = ref<{ kind: string; message: string }>()

const text = (key: SettingKey) => (typeof props.get(key) === 'string' ? (props.get(key) as string) : undefined)
const url = (key: SettingKey) => {
  const path = text(key)
  return path ? imageUrl(path) : undefined
}
const primary = computed(() => text('brand.primary'))
const bar = computed(() => text('brand.bar'))

function colour(key: 'brand.primary' | 'brand.bar', value: string) {
  const hex = value.trim().toLowerCase()
  emit('save', [{ key, value: hex.startsWith('#') ? hex : `#${hex}` }])
}

function pick(kind: 'logo' | 'wordmark' | 'icon', file: File) {
  uploading.value = kind
  imageError.value = undefined
  upload.mutate(
    { kind, file },
    {
      onSettled: () => (uploading.value = undefined),
      onError(error) {
        const why = error instanceof RefusedError ? error.message : ''
        const message =
          why === 'too_large' ? t('businessSettings.brand.tooLarge') : why === 'icon_png' || why === 'icon_size' ? t('businessSettings.brand.iconRule') : error instanceof RefusedError ? t('businessSettings.brand.notImage') : t('businessSettings.errors.notSaved')
        imageError.value = { kind, message }
      },
    },
  )
}
const errorFor = (kind: string) => (imageError.value?.kind === kind ? imageError.value.message : undefined)
</script>

<template>
  <div class="divide-y divide-line">
    <div class="p-4">
      <BrandPreview :name="text('business.name') ?? ''" :primary="primary" :bar="bar" />
    </div>
    <SettingRow :label="t('businessSettings.brand.primary')" :hint="t('businessSettings.brand.primaryHint')" for-id="brand-primary" :saved="saved === 'brand.primary'" :error="errors['brand.primary']">
      <div class="flex items-center gap-3">
        <input type="color" class="size-12 shrink-0 cursor-pointer rounded-lg border border-edge bg-chosen p-1" :value="primary ?? '#5b4cd9'" :aria-label="t('businessSettings.brand.primary')" @change="colour('brand.primary', ($event.target as HTMLInputElement).value)" />
        <SettingText id="brand-primary" class="max-w-36" :value="primary ?? ''" placeholder="#5b4cd9" @save="colour('brand.primary', $event)" />
      </div>
    </SettingRow>
    <SettingRow :label="t('businessSettings.brand.bar')" :hint="t('businessSettings.brand.barHint')" for-id="brand-bar" :saved="saved === 'brand.bar'" :error="errors['brand.bar']">
      <div class="flex items-center gap-3">
        <input type="color" class="size-12 shrink-0 cursor-pointer rounded-lg border border-edge bg-chosen p-1" :value="bar ?? '#f4f4f6'" :aria-label="t('businessSettings.brand.bar')" @change="colour('brand.bar', ($event.target as HTMLInputElement).value)" />
        <SettingText id="brand-bar" class="max-w-36" :value="bar ?? ''" placeholder="#ffffff" @save="colour('brand.bar', $event)" />
      </div>
    </SettingRow>
    <SettingRow :label="t('businessSettings.brand.appName')" :hint="t('businessSettings.brand.appNameHint', { name: appShortName(text('business.name') ?? '') })" for-id="brand-app-name" :saved="saved === 'brand.appName'" :error="errors['brand.appName']">
      <SettingText id="brand-app-name" class="max-w-56" :value="text('brand.appName') ?? ''" :placeholder="appShortName(text('business.name') ?? '')" @save="emit('save', [{ key: 'brand.appName', value: $event }])" />
    </SettingRow>
    <SettingRow :label="t('businessSettings.brand.logo')" :hint="t('businessSettings.brand.logoHint')" :saved="saved === 'brand.logo'" :error="errorFor('logo')">
      <ImageSlot id="brand-logo" :url="url('brand.logo')" accept="image/png,image/jpeg" :busy="uploading === 'logo'" @pick="pick('logo', $event)" />
    </SettingRow>
    <SettingRow :label="t('businessSettings.brand.wordmark')" :hint="t('businessSettings.brand.wordmarkHint')" :saved="saved === 'brand.wordmark'" :error="errorFor('wordmark')">
      <ImageSlot id="brand-wordmark" :url="url('brand.wordmark')" accept="image/png,image/jpeg" :busy="uploading === 'wordmark'" @pick="pick('wordmark', $event)" />
    </SettingRow>
    <SettingRow :label="t('businessSettings.brand.icon')" :hint="t('businessSettings.brand.iconHint')" :saved="saved === 'brand.icon'" :error="errorFor('icon')">
      <ImageSlot id="brand-icon" square :url="url('brand.icon')" accept="image/png" :busy="uploading === 'icon'" @pick="pick('icon', $event)" />
    </SettingRow>
  </div>
</template>
