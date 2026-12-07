<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { SettingKey } from '@core/settings'
import { type ActionShape, actionShapeOf, type ActionTint, actionTintOf, type Surfaces } from '@core/surfaces'
import type { SettingEdit } from '../../../model/settings'
import ActionsSample from './ActionsSample.vue'
import BrandGlassRows from './BrandGlassRows.vue'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'

/**
 * The Action Center, its own look apart from every other sheet (owner, 2026-12-06): its tint (Auto,
 * Light, Dark glass), its shape (a sheet, or floating) and its glass. A sample over a piece of a
 * screen shows each as it is tried; the whole app (`try`) changes at once. How it moves stays the
 * sheets' own.
 */
const props = defineProps<{ get: (key: SettingKey) => unknown; saved?: SettingKey; errors: Partial<Record<SettingKey, string>> }>()
const emit = defineEmits<{ save: [changes: SettingEdit[]]; try: [surfaces: Surfaces] }>()
const { t } = useI18n()

const tint = computed(() => actionTintOf({ actionsTint: props.get('brand.actionsTint') }))
const shape = computed(() => actionShapeOf({ actionsShape: props.get('brand.actionsShape') }))
const tints = computed(() => [
  { value: 'auto' as const, label: t('businessSettings.brand.actionsTints.auto') },
  { value: 'light' as const, label: t('businessSettings.brand.actionsTints.light') },
  { value: 'dark' as const, label: t('businessSettings.brand.actionsTints.dark') },
])
const shapes = computed(() => [
  { value: 'sheet' as const, label: t('businessSettings.brand.actionsShapes.sheet') },
  { value: 'floating' as const, label: t('businessSettings.brand.actionsShapes.floating') },
])

function chooseTint(value: ActionTint) {
  emit('try', { actionsTint: value })
  emit('save', [{ key: 'brand.actionsTint', value }])
}
function chooseShape(value: ActionShape) {
  emit('try', { actionsShape: value })
  emit('save', [{ key: 'brand.actionsShape', value }])
}
</script>

<template>
  <figure class="p-4">
    <figcaption class="quiet-label mb-2">{{ t('businessSettings.brand.preview') }}</figcaption>
    <ActionsSample :shape="shape" />
  </figure>
  <SettingRow :label="t('businessSettings.brand.actionsTint')" :hint="t('businessSettings.brand.actionsTintHint')" :saved="saved === 'brand.actionsTint'" :error="errors['brand.actionsTint']">
    <SettingChoice :label="t('businessSettings.brand.actionsTint')" :options="tints" :value="tint" @choose="chooseTint" />
  </SettingRow>
  <SettingRow :label="t('businessSettings.brand.actionsShape')" :hint="t('businessSettings.brand.actionsShapeHint')" :saved="saved === 'brand.actionsShape'" :error="errors['brand.actionsShape']">
    <SettingChoice :label="t('businessSettings.brand.actionsShape')" :options="shapes" :value="shape" @choose="chooseShape" />
  </SettingRow>
  <BrandGlassRows :get="get" :saved="saved" :errors="errors" :surfaces="['actions']" no-sample @save="emit('save', $event)" @try="emit('try', $event)" />
</template>
