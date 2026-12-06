<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { appShortName } from '@core/installName'
import { RefusedError } from '@core/orderInput'
import type { BrandImage, SettingKey } from '@core/settings'
import { useBrandImage, useBrandImageUrl } from '../../data/queries'
import type { SettingEdit } from '../../model/settings'
import ImageSlot from '../components/settings/ImageSlot.vue'
import SettingChoice from '../components/settings/SettingChoice.vue'
import SettingRow from '../components/settings/SettingRow.vue'
import SettingText from '../components/settings/SettingText.vue'
import UseDefault from '../components/settings/UseDefault.vue'
import { hasSolidBackground } from '@/shared/imageTransparency'
import { isNotAllowed } from '@/shared/notAllowed'

/**
 * The business's images and name on a phone: its app name under the icon, product photos on or off,
 * its logo and wordmark (each for light and for dark screens) and its app icon. The app never shows a
 * logo in the top bar; the logo is for invoices and the sign-in page.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()
const upload = useBrandImage()
const imageUrl = useBrandImageUrl()
const uploading = ref<BrandImage>()
const imageError = ref<{ kind: string; message: string }>()

const text = (key: SettingKey) => (typeof props.get(key) === 'string' ? (props.get(key) as string) : undefined)
const url = (key: SettingKey) => {
  const path = text(key)
  return path ? imageUrl(path) : undefined
}

// A logo or wordmark with its own background shows as a box on a colored screen: said once it is up.
const solid = ref<BrandImage[]>([])
const solidWarning = (...kinds: BrandImage[]) => (kinds.some((kind) => solid.value.includes(kind)) ? t('businessSettings.brand.solidBackground') : undefined)

async function pick(kind: BrandImage, file: File) {
  uploading.value = kind
  imageError.value = undefined
  const isSolid = kind !== 'icon' && (await hasSolidBackground(file))
  solid.value = [...solid.value.filter((other) => other !== kind), ...(isSolid ? [kind] : [])]
  upload.mutate(
    { kind, file },
    {
      onSettled: () => (uploading.value = undefined),
      onError(error) {
        solid.value = solid.value.filter((other) => other !== kind)
        const why = error instanceof RefusedError ? error.message : ''
        const message = isNotAllowed(error)
          ? t('common.notAllowed')
          : why === 'too_large' ? t('businessSettings.brand.tooLarge') : why === 'icon_png' || why === 'icon_size' ? t('businessSettings.brand.iconRule') : error instanceof RefusedError ? t('businessSettings.brand.notImage') : t('businessSettings.errors.notSaved')
        imageError.value = { kind, message }
      },
    },
  )
}
/** Clears a brand setting: Stellara's default applies again. The old image file is kept. */
function clear(key: SettingKey) {
  solid.value = solid.value.filter((kind) => `brand.${kind}` !== key)
  emit('save', [{ key, value: null }])
}
const errorFor = (...kinds: BrandImage[]) => (imageError.value && kinds.includes(imageError.value.kind as BrandImage) ? imageError.value.message : undefined)
</script>

<template>
  <SettingRow :label="t('businessSettings.brand.appName')" :hint="t('businessSettings.brand.appNameHint', { name: appShortName(text('business.name') ?? '') })" for-id="brand-app-name" :saved="saved === 'brand.appName'" :error="errors['brand.appName']">
    <div class="flex flex-wrap items-center gap-3">
      <SettingText id="brand-app-name" class="max-w-56" :value="text('brand.appName') ?? ''" :placeholder="appShortName(text('business.name') ?? '')" @save="emit('save', [{ key: 'brand.appName', value: $event }])" />
      <UseDefault v-if="text('brand.appName')" @clear="clear('brand.appName')" />
    </div>
  </SettingRow>
  <SettingRow :label="t('businessSettings.brand.productPhotos')" :hint="t('businessSettings.brand.productPhotosHint')" :saved="saved === 'brand.productPhotos'" :error="errors['brand.productPhotos']">
    <SettingChoice
      :label="t('businessSettings.brand.productPhotos')"
      :options="[
        { value: 'on', label: t('businessSettings.on') },
        { value: 'off', label: t('businessSettings.off') },
      ]"
      :value="get('brand.productPhotos') === false ? 'off' : 'on'"
      @choose="emit('save', [{ key: 'brand.productPhotos', value: $event === 'on' }])"
    />
  </SettingRow>
  <SettingRow :label="t('businessSettings.brand.logo')" :hint="t('businessSettings.brand.logoHint')" :saved="saved === 'brand.logo' || saved === 'brand.logoDark'" :error="errorFor('logo', 'logoDark')" :warning="solidWarning('logo', 'logoDark')">
    <div class="flex flex-wrap gap-x-6 gap-y-4">
      <ImageSlot id="brand-logo" :caption="t('businessSettings.brand.light')" :url="url('brand.logo')" accept="image/png,image/jpeg" :busy="uploading === 'logo'" @pick="pick('logo', $event)" @clear="clear('brand.logo')" />
      <ImageSlot id="brand-logo-dark" dark :caption="t('businessSettings.brand.dark')" :url="url('brand.logoDark')" accept="image/png,image/jpeg" :busy="uploading === 'logoDark'" @pick="pick('logoDark', $event)" @clear="clear('brand.logoDark')" />
    </div>
  </SettingRow>
  <SettingRow :label="t('businessSettings.brand.wordmark')" :hint="t('businessSettings.brand.wordmarkHint')" :saved="saved === 'brand.wordmark' || saved === 'brand.wordmarkDark'" :error="errorFor('wordmark', 'wordmarkDark')" :warning="solidWarning('wordmark', 'wordmarkDark')">
    <div class="flex flex-wrap gap-x-6 gap-y-4">
      <ImageSlot id="brand-wordmark" :caption="t('businessSettings.brand.light')" :url="url('brand.wordmark')" accept="image/png,image/jpeg" :busy="uploading === 'wordmark'" @pick="pick('wordmark', $event)" @clear="clear('brand.wordmark')" />
      <ImageSlot id="brand-wordmark-dark" dark :caption="t('businessSettings.brand.dark')" :url="url('brand.wordmarkDark')" accept="image/png,image/jpeg" :busy="uploading === 'wordmarkDark'" @pick="pick('wordmarkDark', $event)" @clear="clear('brand.wordmarkDark')" />
    </div>
  </SettingRow>
  <SettingRow :label="t('businessSettings.brand.icon')" :hint="t('businessSettings.brand.iconHint')" :saved="saved === 'brand.icon'" :error="errorFor('icon')">
    <ImageSlot id="brand-icon" square :url="url('brand.icon')" accept="image/png" :busy="uploading === 'icon'" @pick="pick('icon', $event)" @clear="clear('brand.icon')" />
  </SettingRow>
</template>
