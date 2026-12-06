<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { barFills } from '@core/barColors'
import { nearStateColor, readableGround, showsOnWhite } from '@core/contrast'
import { appShortName } from '@core/installName'
import { RefusedError } from '@core/orderInput'
import type { BrandImage, SettingKey } from '@core/settings'
import { useBrandImage, useBrandImageUrl } from '../../data/queries'
import type { SettingEdit } from '../../model/settings'
import BrandFromSiteRow from '../components/settings/BrandFromSiteRow.vue'
import BrandCardRows from '../components/settings/BrandCardRows.vue'
import BrandFieldButtonRows from '../components/settings/BrandFieldButtonRows.vue'
import BrandGlassRows from '../components/settings/BrandGlassRows.vue'
import BrandPreview from '../components/settings/BrandPreview.vue'
import BrandStyleRows from '../components/settings/BrandStyleRows.vue'
import BrandTextRow from '../components/settings/BrandTextRow.vue'
import { brandClashes } from '@/shared/brand'
import { hasSolidBackground } from '@/shared/imageTransparency'
import { isNotAllowed } from '@/shared/notAllowed'
import ImageSlot from '../components/settings/ImageSlot.vue'
import SettingChoice from '../components/settings/SettingChoice.vue'
import SettingRow from '../components/settings/SettingRow.vue'
import SettingText from '../components/settings/SettingText.vue'
import UseDefault from '../components/settings/UseDefault.vue'
import { useBrandFromSite } from './useBrandFromSite'
import { useSurfaceTrial } from './useSurfaceTrial'

/**
 * The business's look: its main and secondary colors (the secondary marks the chosen tab and links),
 * its bars' color (plain, the main color or its own; the bottom bar on a phone plain or the same) and the page's background, previewed as its people will see
 * them, and its logo and wordmark (each for light and for dark screens) and app icon. All of it can be taken from the business's
 * website in one step, set at once with Undo. A background
 * too dark for the page's text is refused here and again on the server. The app never shows a logo in the top bar; the logo is for invoices and
 * the sign-in page, the icon for the phone's home screen.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()
const upload = useBrandImage()
const imageUrl = useBrandImageUrl()
const uploading = ref<BrandImage>()
const imageError = ref<{ kind: string; message: string }>()
const { tryOn } = useSurfaceTrial((key) => props.get(key), () => props.errors)

const text = (key: SettingKey) => (typeof props.get(key) === 'string' ? (props.get(key) as string) : undefined)
const url = (key: SettingKey) => {
  const path = text(key)
  return path ? imageUrl(path) : undefined
}
const primary = computed(() => text('brand.primary'))
const bar = computed(() => text('brand.bar'))
/** Said of the second color, which is saved either way: it looks like a status, or is too light to mark tabs and links. */
const secondaryWarning = computed(() => {
  if (!bar.value) return undefined
  if (nearStateColor(bar.value)) return t('businessSettings.brand.likeStatus')
  if (brandClashes({ primary: primary.value, bar: bar.value })) return t('businessSettings.brand.clash')
  return showsOnWhite(bar.value) ? undefined : t('businessSettings.brand.tooLightForLinks')
})
const background = computed(() => text('brand.background'))
const barStyle = computed(() => text('brand.barStyle') ?? 'neutral')
const barColor = computed(() => text('brand.barColor'))
const bars = computed(() => barFills({ primary: primary.value, barStyle: barStyle.value, barColor: barColor.value, bottomBar: text('brand.bottomBar') }))
const tooDark = ref(false)

function color(key: 'brand.primary' | 'brand.bar' | 'brand.barColor' | 'brand.background', value: string) {
  const typed = value.trim().toLowerCase()
  const hex = typed.startsWith('#') ? typed : `#${typed}`
  if (key === 'brand.background') {
    tooDark.value = /^#[0-9a-f]{6}$/.test(hex) && !readableGround(hex)
    if (tooDark.value) return
  }
  emit('save', [{ key, value: hex }])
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
const site = useBrandFromSite(props.get, (changes) => emit('save', changes))
const errorFor = (...kinds: BrandImage[]) => (imageError.value && kinds.includes(imageError.value.kind as BrandImage) ? imageError.value.message : undefined)
</script>

<template>
  <div class="divide-y divide-line">
    <div class="p-4">
      <BrandPreview :name="text('business.name') ?? ''" :primary="primary" :bar="bar" :primary-text="get('brand.primaryText')" :secondary-text="get('brand.secondaryText')" :top="bars.top" :bottom="bars.bottom" :background="background" />
    </div>
    <BrandFromSiteRow :busy="site.busy.value" :outcome="site.outcome.value" :problem="site.problem.value" @take="site.take($event)" @undo="site.undo()" />
    <SettingRow :label="t('businessSettings.brand.primary')" :hint="t('businessSettings.brand.primaryHint')" for-id="brand-primary" :saved="saved === 'brand.primary'" :error="errors['brand.primary']">
      <div class="flex flex-wrap items-center gap-3">
        <input type="color" class="size-12 shrink-0 cursor-pointer rounded-lg border border-edge bg-chosen p-1" :value="primary ?? '#7c3aed'" :aria-label="t('businessSettings.brand.primary')" @change="color('brand.primary', ($event.target as HTMLInputElement).value)" />
        <SettingText id="brand-primary" class="max-w-36" :value="primary ?? ''" placeholder="#7c3aed" @save="color('brand.primary', $event)" />
        <UseDefault v-if="primary" @clear="clear('brand.primary')" />
      </div>
    </SettingRow>
    <BrandTextRow :label="t('businessSettings.brand.primaryText')" :fill="primary ?? '#7c3aed'" :value="get('brand.primaryText')" :saved="saved === 'brand.primaryText'" :error="errors['brand.primaryText']" @choose="emit('save', [{ key: 'brand.primaryText', value: $event }])" />
    <SettingRow :label="t('businessSettings.brand.bar')" :hint="t('businessSettings.brand.barHint')" for-id="brand-bar" :saved="saved === 'brand.bar'" :error="errors['brand.bar']" :warning="secondaryWarning">
      <div class="flex flex-wrap items-center gap-3">
        <input type="color" class="size-12 shrink-0 cursor-pointer rounded-lg border border-edge bg-chosen p-1" :value="bar ?? '#f4f4f6'" :aria-label="t('businessSettings.brand.bar')" @change="color('brand.bar', ($event.target as HTMLInputElement).value)" />
        <SettingText id="brand-bar" class="max-w-36" :value="bar ?? ''" placeholder="#ffffff" @save="color('brand.bar', $event)" />
        <UseDefault v-if="bar" @clear="clear('brand.bar')" />
      </div>
    </SettingRow>
    <BrandTextRow v-if="bar && showsOnWhite(bar)" :label="t('businessSettings.brand.secondaryText')" :fill="bar" :value="get('brand.secondaryText')" :saved="saved === 'brand.secondaryText'" :error="errors['brand.secondaryText']" @choose="emit('save', [{ key: 'brand.secondaryText', value: $event }])" />
    <SettingRow :label="t('businessSettings.brand.bars')" :hint="t('businessSettings.brand.barsHint')" for-id="brand-bar-color" :saved="saved === 'brand.barStyle' || saved === 'brand.barColor'" :error="errors['brand.barStyle'] ?? errors['brand.barColor']">
      <SettingChoice
        :label="t('businessSettings.brand.bars')"
        :options="[
          { value: 'neutral', label: t('businessSettings.brand.barStyles.neutral') },
          { value: 'main', label: t('businessSettings.brand.barStyles.main') },
          { value: 'custom', label: t('businessSettings.brand.barStyles.custom') },
        ]"
        :value="barStyle"
        @choose="emit('save', [{ key: 'brand.barStyle', value: $event }])"
      />
      <div v-if="barStyle === 'custom'" class="mt-3 flex flex-wrap items-center gap-3">
        <input type="color" class="size-12 shrink-0 cursor-pointer rounded-lg border border-edge bg-chosen p-1" :value="barColor ?? bar ?? '#f4f4f6'" :aria-label="t('businessSettings.brand.barColor')" @change="color('brand.barColor', ($event.target as HTMLInputElement).value)" />
        <SettingText id="brand-bar-color" class="max-w-36" :value="barColor ?? ''" placeholder="#ffffff" @save="color('brand.barColor', $event)" />
      </div>
    </SettingRow>
    <SettingRow v-if="barStyle !== 'neutral'" :label="t('businessSettings.brand.bottomBar')" :hint="t('businessSettings.brand.bottomBarHint')" :saved="saved === 'brand.bottomBar'" :error="errors['brand.bottomBar']">
      <SettingChoice
        :label="t('businessSettings.brand.bottomBar')"
        :options="[
          { value: 'neutral', label: t('businessSettings.brand.bottomBars.neutral') },
          { value: 'same', label: t('businessSettings.brand.bottomBars.same') },
        ]"
        :value="text('brand.bottomBar') ?? 'neutral'"
        @choose="emit('save', [{ key: 'brand.bottomBar', value: $event }])"
      />
    </SettingRow>
    <SettingRow :label="t('businessSettings.brand.background')" :hint="t('businessSettings.brand.backgroundHint')" for-id="brand-background" :saved="saved === 'brand.background'" :error="tooDark ? t('businessSettings.brand.tooDark') : errors['brand.background']">
      <div class="flex flex-wrap items-center gap-3">
        <input type="color" class="size-12 shrink-0 cursor-pointer rounded-lg border border-edge bg-chosen p-1" :value="background ?? '#f5f5f7'" :aria-label="t('businessSettings.brand.background')" @change="color('brand.background', ($event.target as HTMLInputElement).value)" />
        <SettingText id="brand-background" class="max-w-36" :value="background ?? ''" placeholder="#f5f5f7" @save="color('brand.background', $event)" />
        <UseDefault v-if="background" @clear="clear('brand.background')" />
      </div>
    </SettingRow>
    <BrandStyleRows :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" />
    <BrandFieldButtonRows :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" @try="tryOn" />
    <BrandCardRows :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" @try="tryOn" />
    <BrandGlassRows :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" @try="tryOn" />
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
  </div>
</template>
