<script setup lang="ts">
import { appBrand } from '@core/appBrand'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { barFills } from '@core/barColors'
import { nearStateColor, readableGround, showsOnWhite } from '@core/contrast'
import type { SettingKey } from '@core/settings'
import type { SettingEdit } from '../../model/settings'
import BrandFromSiteRow from '../components/settings/BrandFromSiteRow.vue'
import BrandGreyRow from '../components/settings/BrandGreyRow.vue'
import BrandPreview from '../components/settings/BrandPreview.vue'
import BrandTextRow from '../components/settings/BrandTextRow.vue'
import SettingRow from '../components/settings/SettingRow.vue'
import SettingText from '../components/settings/SettingText.vue'
import { typedColor } from '../components/settings/typedColor'
import UseDefault from '../components/settings/UseDefault.vue'
import { brandClashes } from '@/shared/brand'
import { useBrandFromSite } from './useBrandFromSite'

/**
 * The brand's colors, in two places (owner, 2026-12-06). Essentials: a preview as its people will see
 * them, taking the colors from the business's website in one step (with Undo), and its main and second
 * colors with the text on each. The page: its background and how its greys lean. A background too dark
 * for the page's text is refused here and again on the server.
 */
const props = defineProps<{
  get: (key: SettingKey) => unknown
  saved?: SettingKey
  errors: Partial<Record<SettingKey, string>>
  /** The brand screen's essentials (preview, from the website, main and second colors), or the page's background and greys. */
  show: 'essentials' | 'page'
}>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()

const text = (key: SettingKey) => (typeof props.get(key) === 'string' ? (props.get(key) as string) : undefined)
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
const bars = computed(() => barFills({ primary: primary.value, barStyle: text('brand.barStyle') ?? 'neutral', barColor: text('brand.barColor'), bottomBar: text('brand.bottomBar') }))
const tooDark = ref(false)

function color(key: 'brand.primary' | 'brand.bar' | 'brand.background', value: string) {
  const hex = typedColor(value)
  if (key === 'brand.background') {
    tooDark.value = /^#[0-9a-f]{6}$/.test(hex) && !readableGround(hex)
    if (tooDark.value) return
  }
  emit('save', [{ key, value: hex }])
}
/** Clears a color: Stellara's default applies again. */
const clear = (key: SettingKey) => emit('save', [{ key, value: null }])
const site = useBrandFromSite(props.get, (changes) => emit('save', changes))
</script>

<template>
  <template v-if="show === 'essentials'">
  <div class="p-4">
    <BrandPreview :name="text('business.name') ?? ''" :primary="primary" :bar="bar" :primary-text="get('brand.primaryText')" :secondary-text="get('brand.secondaryText')" :top="bars.top" :bottom="bars.bottom" :background="background" />
  </div>
  <BrandFromSiteRow :busy="site.busy.value" :outcome="site.outcome.value" :problem="site.problem.value" @take="site.take($event)" @undo="site.undo()" />
  <SettingRow :label="t('businessSettings.brand.primary')" :hint="t('businessSettings.brand.primaryHint')" for-id="brand-primary" :saved="saved === 'brand.primary'" :error="errors['brand.primary']">
    <div class="flex flex-wrap items-center gap-3">
      <input type="color" class="size-12 shrink-0 cursor-pointer rounded-lg border border-edge bg-chosen p-1" :value="primary ?? appBrand.primary" :aria-label="t('businessSettings.brand.primary')" @change="color('brand.primary', ($event.target as HTMLInputElement).value)" />
      <SettingText id="brand-primary" class="max-w-36" :value="primary ?? ''" :placeholder="appBrand.primary" @save="color('brand.primary', $event)" />
      <UseDefault v-if="primary" @clear="clear('brand.primary')" />
    </div>
  </SettingRow>
  <BrandTextRow :label="t('businessSettings.brand.primaryText')" :fill="primary ?? appBrand.primary" :value="get('brand.primaryText')" :saved="saved === 'brand.primaryText'" :error="errors['brand.primaryText']" @choose="emit('save', [{ key: 'brand.primaryText', value: $event }])" />
  <SettingRow :label="t('businessSettings.brand.bar')" :hint="t('businessSettings.brand.barHint')" for-id="brand-bar" :saved="saved === 'brand.bar'" :error="errors['brand.bar']" :warning="secondaryWarning">
    <div class="flex flex-wrap items-center gap-3">
      <input type="color" class="size-12 shrink-0 cursor-pointer rounded-lg border border-edge bg-chosen p-1" :value="bar ?? '#f4f4f6'" :aria-label="t('businessSettings.brand.bar')" @change="color('brand.bar', ($event.target as HTMLInputElement).value)" />
      <SettingText id="brand-bar" class="max-w-36" :value="bar ?? ''" placeholder="#ffffff" @save="color('brand.bar', $event)" />
      <UseDefault v-if="bar" @clear="clear('brand.bar')" />
    </div>
  </SettingRow>
  <BrandTextRow v-if="bar && showsOnWhite(bar)" :label="t('businessSettings.brand.secondaryText')" :fill="bar" :value="get('brand.secondaryText')" :saved="saved === 'brand.secondaryText'" :error="errors['brand.secondaryText']" @choose="emit('save', [{ key: 'brand.secondaryText', value: $event }])" />
</template>
<template v-else>
  <SettingRow :label="t('businessSettings.brand.background')" :hint="t('businessSettings.brand.backgroundHint')" for-id="brand-background" :saved="saved === 'brand.background'" :error="tooDark ? t('businessSettings.brand.tooDark') : errors['brand.background']">
    <div class="flex flex-wrap items-center gap-3">
      <input type="color" class="size-12 shrink-0 cursor-pointer rounded-lg border border-edge bg-chosen p-1" :value="background ?? appBrand.background" :aria-label="t('businessSettings.brand.background')" @change="color('brand.background', ($event.target as HTMLInputElement).value)" />
      <SettingText id="brand-background" class="max-w-36" :value="background ?? ''" :placeholder="appBrand.background" @save="color('brand.background', $event)" />
      <UseDefault v-if="background" @clear="clear('brand.background')" />
    </div>
  </SettingRow>
  <BrandGreyRow :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" />
</template>
</template>
