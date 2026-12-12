<script setup lang="ts">
import { computed, nextTick, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { glassSetting } from '@core/surfaces'
import { type SettingKey, settingSpecs } from '@core/settings'
import AppIcon from '@/shared/AppIcon.vue'
import ConfirmSheet from '@/shared/ConfirmSheet.vue'
import type { SettingEdit } from '../../model/settings'
import BrandActionsPart from '../components/settings/BrandActionsPart.vue'
import BrandBarRows from '../components/settings/BrandBarRows.vue'
import BrandButtonRows from '../components/settings/BrandButtonRows.vue'
import BrandCardRows from '../components/settings/BrandCardRows.vue'
import BrandFieldRows from '../components/settings/BrandFieldRows.vue'
import BrandGlassRows from '../components/settings/BrandGlassRows.vue'
import BrandStyleRows from '../components/settings/BrandStyleRows.vue'
import BrandTopBarDepthRows from '../components/settings/BrandTopBarDepthRows.vue'
import BrandColorsPart from './BrandColorsPart.vue'
import BrandImagesPart from './BrandImagesPart.vue'
import { useSurfaceTrial } from './useSurfaceTrial'
import { vListKeys } from '@/shared/listKeys'

/**
 * The business's look (owner, 2026-12-06), in two steps so it never overwhelms. First what most
 * businesses need and nothing else: a preview, taking the brand from its website, its main and second
 * colors, and its logo, icon and name. Then Fine-tune, a short list, each opening its own page (kept in
 * the address, `?part=`, so going back returns to the list): background and greys, font and corners,
 * bar colors, depth, glass, text fields and the Action Center. A page can put itself back as the look
 * has it. Every change shows across the whole app at once; surfaces are tried on before they are
 * saved (`useSurfaceTrial`).
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { tryOn } = useSurfaceTrial((key) => props.get(key), () => props.errors)
const resetting = useTemplateRef('resetting')
const resettingAll = useTemplateRef('resettingAll')
const pageTop = useTemplateRef('pageTop')

const fineParts = ['page', 'type', 'bars', 'depth', 'pictureCards', 'glass', 'fields', 'actions'] as const
const parts = ['images', ...fineParts] as const
type Part = (typeof parts)[number]
const open = computed(() => parts.find((part) => part === route.query.part))

function go(part: Part) {
  void router.push({ query: { ...route.query, part } })
}
function back() {
  if (window.history.state?.back) router.back()
  else void router.replace({ query: { ...route.query, part: undefined } })
}
watch(open, async (part) => {
  if (!part) return
  await nextTick()
  pageTop.value?.focus({ preventScroll: true })
  pageTop.value?.scrollIntoView({ block: 'nearest' })
})

const words = (part: Part) =>
  ({
    images: { title: t('businessSettings.brand.parts.images'), hint: t('businessSettings.brand.parts.imagesHint') },
    page: { title: t('businessSettings.brand.parts.page'), hint: t('businessSettings.brand.parts.pageHint') },
    type: { title: t('businessSettings.brand.parts.type'), hint: t('businessSettings.brand.parts.typeHint') },
    bars: { title: t('businessSettings.brand.parts.bars'), hint: t('businessSettings.brand.parts.barsHint') },
    depth: { title: t('businessSettings.brand.parts.depth'), hint: t('businessSettings.brand.parts.depthHint') },
    pictureCards: { title: t('businessSettings.brand.parts.pictureCards'), hint: t('businessSettings.brand.parts.pictureCardsHint') },
    glass: { title: t('businessSettings.brand.parts.glass'), hint: t('businessSettings.brand.parts.glassHint') },
    fields: { title: t('businessSettings.brand.parts.fields'), hint: t('businessSettings.brand.parts.fieldsHint') },
    actions: { title: t('businessSettings.brand.parts.actions'), hint: t('businessSettings.brand.parts.actionsHint') },
  })[part]

/** What each page sets, so it can be put back as the look has it; glass is shared, so each takes back only its own panels. */
const pageKeys: Record<Exclude<Part, 'images'>, SettingKey[]> = {
  page: ['brand.background', 'brand.neutral', 'brand.greyColor'],
  type: ['brand.shape', 'brand.font'],
  bars: ['brand.barStyle', 'brand.barColor', 'brand.bottomBar'],
  depth: ['brand.topBarDepth', 'brand.topBarFlatAtRest', 'brand.buttonDepth', 'brand.card'],
  pictureCards: ['brand.productCard', 'brand.favoriteCard'],
  glass: [],
  fields: ['brand.fieldStyle'],
  actions: ['brand.actionsTint'],
}
function resetEdits(part: Exclude<Part, 'images'>): SettingEdit[] {
  const edits: SettingEdit[] = pageKeys[part].flatMap((key) => {
    const spec = settingSpecs[key]
    if (spec.default !== undefined) return [{ key, value: spec.default }]
    return spec.clearable ? [{ key, value: null }] : []
  })
  if (part === 'glass' || part === 'actions') {
    const parsed = glassSetting.safeParse(props.get('brand.glass') ?? {})
    const glass = parsed.success ? parsed.data : {}
    const kept = part === 'glass' ? (glass.actions ? { actions: glass.actions } : {}) : Object.fromEntries(Object.entries(glass).filter(([surface]) => surface !== 'actions'))
    edits.push({ key: 'brand.glass', value: kept })
  }
  return edits
}
function reset() {
  const part = open.value
  if (!part || part === 'images') return
  const edits = resetEdits(part)
  if (edits.length > 0) emit('save', edits)
}
/** Every Fine-tune page at once (owner, 2026-12-12); the colors, logo, wordmark, icon, app name and photos stay. */
function resetAll() {
  const keys = [...new Set(fineParts.flatMap((part) => pageKeys[part])), 'brand.glass'] as SettingKey[]
  const edits: SettingEdit[] = keys.flatMap((key) => {
    const spec = settingSpecs[key]
    if (spec.default !== undefined) return [{ key, value: spec.default }]
    return spec.clearable ? [{ key, value: null }] : []
  })
  emit('save', edits)
}
const row = 'pressable flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left active:bg-tap'
</script>

<template>
  <!-- The essentials, then the list of what can be fine-tuned. -->
  <div v-if="!open" class="divide-y divide-line">
    <BrandColorsPart show="essentials" :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" />
    <button type="button" :class="row" @click="go('images')">
      <span class="min-w-0 flex-1">
        <span class="block font-semibold">{{ words('images').title }}</span>
        <span class="block text-sm text-muted">{{ words('images').hint }}</span>
      </span>
      <AppIcon name="chevron-right" :size="20" class="shrink-0 text-muted" />
    </button>
    <section :aria-labelledby="'brand-fine-tune'">
      <h3 id="brand-fine-tune" class="quiet-label bg-well/60 px-4 pt-4 pb-2">{{ t('businessSettings.brand.fineTune') }}</h3>
      <ul v-list-keys class="divide-y divide-line">
        <li v-for="part in fineParts" :key="part">
          <button type="button" :class="row" @click="go(part)">
            <span class="min-w-0 flex-1">
              <span class="block font-semibold">{{ words(part).title }}</span>
              <span class="block text-sm text-muted">{{ words(part).hint }}</span>
            </span>
            <AppIcon name="chevron-right" :size="20" class="shrink-0 text-muted" />
          </button>
        </li>
      </ul>
      <div class="border-t border-line p-4">
        <button type="button" data-reset-all class="pressable min-h-11 rounded-lg px-3 font-semibold text-brand-text active:bg-tap" @click="resettingAll?.open()">{{ t('businessSettings.brand.resetAll') }}</button>
      </div>
    </section>
    <ConfirmSheet ref="resettingAll" :title="t('businessSettings.brand.resetAllTitle')" :about="t('businessSettings.brand.resetAllKeeps')" :action-label="t('businessSettings.brand.resetAll')" :safe-label="t('businessSettings.brand.resetAllKeep')" @confirm="resetAll" />
  </div>

  <!-- One part on its own page. -->
  <section v-else :aria-labelledby="`brand-part-${open}`">
    <div class="flex items-center gap-1 border-b border-line px-2 py-2">
      <button ref="pageTop" type="button" class="pressable flex min-h-11 items-center gap-1 rounded-lg pr-3 pl-1 font-semibold text-brand-text active:bg-tap" @click="back">
        <AppIcon name="chevron-left" :size="20" />{{ t('businessSettings.brand.backToBrand') }}
      </button>
    </div>
    <header class="px-4 pt-4 pb-2">
      <h3 :id="`brand-part-${open}`" class="text-lg font-bold">{{ words(open).title }}</h3>
      <p class="text-sm text-muted">{{ words(open).hint }}</p>
    </header>
    <div class="divide-y divide-line">
      <BrandImagesPart v-if="open === 'images'" :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" />
      <BrandColorsPart v-else-if="open === 'page'" show="page" :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" />
      <BrandStyleRows v-else-if="open === 'type'" :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" />
      <BrandBarRows v-else-if="open === 'bars'" :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" />
      <template v-else-if="open === 'depth'">
        <h4 class="quiet-label px-4 pt-4">{{ t('businessSettings.brand.depthParts.top') }}</h4>
        <BrandTopBarDepthRows :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" @try="tryOn" />
        <h4 class="quiet-label px-4 pt-4">{{ t('businessSettings.brand.depthParts.buttons') }}</h4>
        <BrandButtonRows :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" @try="tryOn" />
        <h4 class="quiet-label px-4 pt-4">{{ t('businessSettings.brand.depthParts.cards') }}</h4>
        <BrandCardRows :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" @try="tryOn" />
      </template>
      <template v-else-if="open === 'pictureCards'">
        <h4 class="quiet-label px-4 pt-4">{{ t('businessSettings.brand.pictureCards.product') }}</h4>
        <BrandCardRows setting="brand.productCard" :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" @try="tryOn" />
        <h4 class="quiet-label px-4 pt-4">{{ t('businessSettings.brand.pictureCards.favorite') }}</h4>
        <BrandCardRows setting="brand.favoriteCard" :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" @try="tryOn" />
      </template>
      <BrandGlassRows v-else-if="open === 'glass'" :get="get" :saved="saved" :errors="errors" :surfaces="['top', 'bars', 'sheets', 'panels', 'modals']" @save="emit('save', $event)" @try="tryOn" />
      <BrandFieldRows v-else-if="open === 'fields'" :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" @try="tryOn" />
      <BrandActionsPart v-else :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" @try="tryOn" />
    </div>
    <div v-if="open !== 'images'" class="border-t border-line p-4">
      <button type="button" class="pressable min-h-11 rounded-lg px-3 font-semibold text-brand-text active:bg-tap" @click="resetting?.open()">{{ t('businessSettings.brand.reset') }}</button>
    </div>
    <ConfirmSheet ref="resetting" :title="t('businessSettings.brand.resetTitle')" :about="words(open).title" :action-label="t('businessSettings.brand.reset')" :safe-label="t('businessSettings.brand.resetKeep')" @confirm="reset" />
  </section>
</template>
