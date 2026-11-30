<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { codeMax, nameMax, type ProductRecord, type ProductValues, unitMax } from '@core/products'
import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import ToggleSwitch from '@/shared/ToggleSwitch.vue'
import ProductPhoto from './ProductPhoto.vue'
import SettingChoice from '../settings/SettingChoice.vue'

/**
 * Adding a product, or changing one: its item code (required, its own), its names and units in
 * both languages (the Spanish left empty is the English), its category or a new one, whether it is
 * on the FDA's Food Traceability List, and whether clients can order it. A product already saved
 * also has its photo here, saved on its own as soon as it is chosen; a new one gets it once saved.
 */
const props = defineProps<{
  categories: { id: string; name: string }[]
  /** Another product has this code. */
  taken: (code: string, except?: string) => boolean
  saving: boolean
  error?: string
  /** The open product's photo, its saving, and why it was not saved. */
  photo?: { url?: string; busy: boolean; error?: string; canGenerate: boolean; request?: { id: string; status: 'waiting' | 'applied' | 'ready'; url?: string } }
}>()
const emit = defineEmits<{
  save: [product: ProductValues]
  photo: [productId: string, file: File]
  removePhoto: [productId: string]
  generatePhoto: [productId: string]
  answerPhoto: [requestId: string, answer: 'keep' | 'discard' | 'undo']
}>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')

const editing = ref<string>()
const code = ref('')
const nameEn = ref('')
const nameEs = ref('')
const unitEn = ref('')
const unitEs = ref('')
/** A category's id, or '' for a new one named below. */
const category = ref('')
const newCategory = ref('')
const traceability = ref(false)
const active = ref(true)
const tried = ref(false)

function open(product?: ProductRecord) {
  editing.value = product?.id
  code.value = product?.itemCode ?? ''
  nameEn.value = product?.name.en ?? ''
  // A Spanish name or unit the same as the English shows empty, as it was entered.
  nameEs.value = product && product.name.es !== product.name.en ? product.name.es : ''
  unitEn.value = product?.unit.en ?? ''
  unitEs.value = product && product.unit.es !== product.unit.en ? product.unit.es : ''
  category.value = product?.categoryId ?? props.categories[0]?.id ?? ''
  newCategory.value = ''
  traceability.value = product?.traceability ?? false
  active.value = product?.active ?? true
  tried.value = false
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

const codeTaken = computed(() => code.value.trim() !== '' && props.taken(code.value, editing.value))

function submit() {
  tried.value = true
  if (codeTaken.value) return
  emit('save', {
    ...(editing.value ? { id: editing.value } : {}),
    itemCode: code.value.trim(),
    name: { en: nameEn.value.trim(), es: nameEs.value.trim() || nameEn.value.trim() },
    unit: { en: unitEn.value.trim(), es: unitEs.value.trim() || unitEn.value.trim() },
    category: category.value ? { id: category.value } : { name: newCategory.value.trim() },
    traceability: traceability.value,
    active: active.value,
  })
}
const field = 'mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base'
</script>

<template>
  <SheetDialog ref="sheet" :title="editing ? t('businessSettings.products.editTitle') : t('businessSettings.products.newTitle')">
    <form class="space-y-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]" @submit.prevent="submit">
      <ProductPhoto
        v-if="editing && photo"
        v-bind="photo"
        @pick="editing && emit('photo', editing, $event)"
        @remove="editing && emit('removePhoto', editing)"
        @generate="editing && emit('generatePhoto', editing)"
        @answer="(requestId, answer) => emit('answerPhoto', requestId, answer)"
      />
      <label class="block">
        <span class="font-semibold">{{ t('businessSettings.products.code') }}</span>
        <input v-model="code" :class="field" :maxlength="codeMax" required autocomplete="off" autocapitalize="characters" spellcheck="false" :aria-invalid="tried && codeTaken" aria-describedby="product-code-taken" />
        <span v-if="tried && codeTaken" id="product-code-taken" class="mt-1 block text-sm font-semibold text-problem">{{ t('businessSettings.products.codeTaken') }}</span>
      </label>
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="block">
          <span class="font-semibold">{{ t('businessSettings.products.nameEn') }}</span>
          <input v-model="nameEn" :class="field" :maxlength="nameMax" required autocomplete="off" />
        </label>
        <label class="block">
          <span class="font-semibold">{{ t('businessSettings.products.nameEs') }}</span>
          <input v-model="nameEs" :class="field" :maxlength="nameMax" autocomplete="off" :placeholder="t('businessSettings.products.sameAsEnglish')" />
        </label>
        <label class="block">
          <span class="font-semibold">{{ t('businessSettings.products.unitEn') }}</span>
          <input v-model="unitEn" :class="field" :maxlength="unitMax" autocomplete="off" :placeholder="t('businessSettings.products.unitExample')" />
        </label>
        <label class="block">
          <span class="font-semibold">{{ t('businessSettings.products.unitEs') }}</span>
          <input v-model="unitEs" :class="field" :maxlength="unitMax" autocomplete="off" :placeholder="t('businessSettings.products.sameAsEnglish')" />
        </label>
      </div>
      <div>
        <p class="mb-1 font-semibold">{{ t('businessSettings.products.category') }}</p>
        <SettingChoice
          :label="t('businessSettings.products.category')"
          :options="[...categories.map((item) => ({ value: item.id, label: item.name })), { value: '', label: t('businessSettings.products.newCategory') }]"
          :value="category"
          @choose="category = $event"
        />
        <label v-if="category === ''" class="mt-3 block">
          <span class="font-semibold">{{ t('businessSettings.products.categoryName') }}</span>
          <input v-model="newCategory" :class="field" maxlength="80" required autocomplete="off" autocapitalize="words" />
        </label>
      </div>
      <div class="divide-y divide-line rounded-lg border border-line">
        <ToggleSwitch :label="t('businessSettings.products.traceability')" :hint="t('businessSettings.products.traceabilityHint')" :on="traceability" @flip="traceability = !traceability" />
        <ToggleSwitch :label="t('businessSettings.products.active')" :hint="t('businessSettings.products.activeHint')" :on="active" @flip="active = !active" />
      </div>
      <p v-if="error" class="text-sm font-semibold text-problem" role="alert">{{ error }}</p>
      <AsyncButton type="submit" class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60" :busy="saving" :label="t('businessSettings.products.save')" :busy-label="t('common.saving')" />
    </form>
  </SheetDialog>
</template>
