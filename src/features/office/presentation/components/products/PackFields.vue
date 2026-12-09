<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { hasPack, type Pack, packText, type SellUnit, sellUnits, sellWords, type SizeUnit, sizeUnits, sizeWords } from '@core/packs'
import { packNumberMax } from '@core/products'

/**
 * How a product is packed, as fields: what it is sold by, how many are inside, and the size of each.
 * Below them, the words every screen, order and invoice will show, in both languages, written from
 * the fields. A pack read from a catalog's own text says so until someone saves it.
 */
const props = defineProps<{
  pack: Pack
  /** Read from a catalog's text, not yet checked by a person. */
  proposed: boolean
}>()
/** The pack, and whether it can be saved (numbers that fit, a size with its unit). */
const emit = defineEmits<{ change: [pack: Pack, valid: boolean] }>()
const { t, locale } = useI18n()

const sellUnit = ref<SellUnit | ''>('')
const count = ref('')
const size = ref('')
const sizeUnit = ref<SizeUnit | ''>('')

function fill(pack: Pack) {
  sellUnit.value = pack.sellUnit ?? ''
  count.value = pack.count === null ? '' : String(pack.count)
  size.value = pack.size === null ? '' : String(pack.size)
  sizeUnit.value = pack.sizeUnit ?? ''
}

/** A number typed with a point or a comma; null when empty, undefined when it is not one that fits. */
function numberOf(text: string, whole: boolean): number | null | undefined {
  if (text.trim() === '') return null
  const said = Number(text.trim().replace(',', '.'))
  return Number.isFinite(said) && said > 0 && said <= packNumberMax && (!whole || Number.isInteger(said)) ? said : undefined
}
const countValue = computed(() => numberOf(count.value, true))
const sizeValue = computed(() => numberOf(size.value, false))
const typed = computed<Pack>(() => ({
  sellUnit: sellUnit.value || null,
  count: countValue.value ?? null,
  size: sizeValue.value ?? null,
  // A size needs its unit; a unit with no size says nothing.
  sizeUnit: sizeValue.value ? sizeUnit.value || null : null,
}))
const changed = () => emit('change', typed.value, countValue.value !== undefined && sizeValue.value !== undefined && !sizeWithoutUnit.value)
// Filled from the product, never again from what was typed here ("1." on its way to "1.5" stays).
watch(
  () => props.pack,
  (pack) => {
    if (JSON.stringify(pack) !== JSON.stringify(typed.value)) fill(pack)
  },
  { immediate: true },
)

const shown = computed(() => (hasPack(typed.value) ? { en: packText(typed.value, 'en'), es: packText(typed.value, 'es') } : undefined))
const sizeWithoutUnit = computed(() => !!sizeValue.value && !sizeUnit.value)
const sellOptions = computed(() => sellUnits.map((unit) => ({ value: unit, label: sellWords[unit][locale.value === 'es' ? 'es' : 'en'] })))
const sizeOptions = computed(() => sizeUnits.map((unit) => ({ value: unit, label: sizeWords[unit][locale.value === 'es' ? 'es' : 'en'] })))
const field = 'mt-1 h-12 w-full ui-field px-3 text-base'
</script>

<template>
  <fieldset class="space-y-3">
    <legend class="font-semibold">{{ t('businessSettings.products.pack.title') }}</legend>
    <p v-if="proposed && shown" class="rounded-lg bg-brand-tint px-3 py-2 text-sm">{{ t('businessSettings.products.pack.proposed') }}</p>
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <label class="col-span-2 block sm:col-span-1">
        <span class="text-sm font-semibold">{{ t('businessSettings.products.pack.soldBy') }}</span>
        <select v-model="sellUnit" :class="field" @change="changed">
          <option value="">{{ t('businessSettings.products.pack.notSet') }}</option>
          <option v-for="option in sellOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
      </label>
      <label class="block">
        <span class="text-sm font-semibold">{{ t('businessSettings.products.pack.count') }}</span>
        <input v-model="count" :class="field" inputmode="numeric" autocomplete="off" :aria-invalid="countValue === undefined" @input="changed" />
      </label>
      <label class="block">
        <span class="text-sm font-semibold">{{ t('businessSettings.products.pack.size') }}</span>
        <input v-model="size" :class="field" inputmode="decimal" autocomplete="off" :aria-invalid="sizeValue === undefined" @input="changed" />
      </label>
      <label class="col-span-2 block sm:col-span-1">
        <span class="text-sm font-semibold">{{ t('businessSettings.products.pack.sizeUnit') }}</span>
        <select v-model="sizeUnit" :class="field" :aria-invalid="sizeWithoutUnit" @change="changed">
          <option value="">{{ t('businessSettings.products.pack.notSet') }}</option>
          <option v-for="option in sizeOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
      </label>
    </div>
    <p v-if="countValue === undefined || sizeValue === undefined" class="text-sm font-semibold text-problem" role="alert">{{ t('businessSettings.products.pack.notANumber') }}</p>
    <p v-else-if="sizeWithoutUnit" class="text-sm font-semibold text-problem" role="alert">{{ t('businessSettings.products.pack.needsUnit') }}</p>
    <p v-if="shown" class="text-sm text-muted">
      {{ t('businessSettings.products.pack.shownAs') }} <span class="font-semibold text-ink">{{ shown.en }}</span>{{ t('order.summary.separator') }}<span class="font-semibold text-ink" lang="es">{{ shown.es }}</span>
    </p>
    <p v-else class="text-sm text-muted">{{ t('businessSettings.products.pack.hint') }}</p>
  </fieldset>
</template>
