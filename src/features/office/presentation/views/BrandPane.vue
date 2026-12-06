<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import type { SettingKey } from '@core/settings'
import type { SettingEdit } from '../../model/settings'
import BrandBarRows from '../components/settings/BrandBarRows.vue'
import BrandActionsTintRow from '../components/settings/BrandActionsTintRow.vue'
import BrandButtonRows from '../components/settings/BrandButtonRows.vue'
import BrandCardRows from '../components/settings/BrandCardRows.vue'
import BrandFieldRows from '../components/settings/BrandFieldRows.vue'
import BrandGlassRows from '../components/settings/BrandGlassRows.vue'
import BrandPart from '../components/settings/BrandPart.vue'
import BrandStyleRows from '../components/settings/BrandStyleRows.vue'
import BrandColorsPart from './BrandColorsPart.vue'
import BrandImagesPart from './BrandImagesPart.vue'
import { useSurfaceTrial } from './useSurfaceTrial'

/**
 * The business's look, one component at a time (owner, 2026-12-06): colors, font and corners, the
 * bars, buttons, cards, text fields, sheets and windows, and its images and name. Each part folds open
 * to a sample and its settings; one is open at a time, kept in the address (`?part=`), so going back
 * returns to it. Every change shows across the whole app at once; sliders and choices of surfaces are
 * tried on before they are saved (`useSurfaceTrial`).
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]] }>()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { tryOn } = useSurfaceTrial((key) => props.get(key), () => props.errors)

const parts = ['colors', 'type', 'bars', 'buttons', 'cards', 'fields', 'panels', 'images'] as const
type Part = (typeof parts)[number]
const open = computed(() => parts.find((part) => part === route.query.part))
function toggle(part: Part) {
  void router.replace({ query: { ...route.query, part: open.value === part ? undefined : part } })
}
const words = computed<Record<Part, { title: string; hint: string }>>(() => ({
  colors: { title: t('businessSettings.brand.parts.colors'), hint: t('businessSettings.brand.parts.colorsHint') },
  type: { title: t('businessSettings.brand.parts.type'), hint: t('businessSettings.brand.parts.typeHint') },
  bars: { title: t('businessSettings.brand.parts.bars'), hint: t('businessSettings.brand.parts.barsHint') },
  buttons: { title: t('businessSettings.brand.parts.buttons'), hint: t('businessSettings.brand.parts.buttonsHint') },
  cards: { title: t('businessSettings.brand.parts.cards'), hint: t('businessSettings.brand.parts.cardsHint') },
  fields: { title: t('businessSettings.brand.parts.fields'), hint: t('businessSettings.brand.parts.fieldsHint') },
  panels: { title: t('businessSettings.brand.parts.panels'), hint: t('businessSettings.brand.parts.panelsHint') },
  images: { title: t('businessSettings.brand.parts.images'), hint: t('businessSettings.brand.parts.imagesHint') },
}))
</script>

<template>
  <div class="divide-y divide-line">
    <BrandPart v-for="part in parts" :key="part" :title="words[part].title" :hint="words[part].hint" :open="open === part" @toggle="toggle(part)">
      <BrandColorsPart v-if="part === 'colors'" :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" />
      <BrandStyleRows v-else-if="part === 'type'" :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" />
      <BrandBarRows v-else-if="part === 'bars'" :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" @try="tryOn" />
      <BrandButtonRows v-else-if="part === 'buttons'" :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" @try="tryOn" />
      <BrandCardRows v-else-if="part === 'cards'" :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" @try="tryOn" />
      <BrandFieldRows v-else-if="part === 'fields'" :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" @try="tryOn" />
      <template v-else-if="part === 'panels'">
        <BrandActionsTintRow :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" @try="tryOn" />
        <BrandGlassRows :get="get" :saved="saved" :errors="errors" :surfaces="['sheets', 'panels', 'modals']" @save="emit('save', $event)" @try="tryOn" />
      </template>
      <BrandImagesPart v-else :get="get" :saved="saved" :errors="errors" @save="emit('save', $event)" />
    </BrandPart>
  </div>
</template>
