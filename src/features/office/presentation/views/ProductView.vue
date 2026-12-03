<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { RefusedError } from '@core/orderInput'
import { codeTaken, type ProductValues } from '@core/products'
import AsyncButton from '@/shared/AsyncButton.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import type { AppLocale } from '@/shared/i18n'
import { isNotAllowed } from '@/shared/notAllowed'
import { useRegion } from '@/shared/region'
import { useProductsQuery, useSaveProduct } from '../../data/productQueries'
import ProductForm from '../components/products/ProductForm.vue'
import OfficeLayout from './OfficeLayout.vue'
import { useProductPhotos } from './useProductPhotos'

/**
 * One product on a page of its own (Negocio, Productos): its code, names, units, category,
 * traceability, whether clients can order it, and its photo. A new one at "new". Save in the bar;
 * saved, it goes back to the list with the product chosen. Back keeps the list's filter.
 */
const props = defineProps<{ productId: string }>()
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const products = useProductsQuery()
const { region, retry } = useRegion(products)
const saving = useSaveProduct()
const error = ref<string>()

const book = computed(() => products.data.value)
const isNew = computed(() => props.productId === 'new')
const product = computed(() => (isNew.value ? undefined : book.value?.products.find((item) => item.id === props.productId)))
const lang = computed(() => locale.value as AppLocale)
const categories = computed(() => (book.value?.categories ?? []).map((category) => ({ id: category.id, name: category.name[lang.value] })))
const taken = (code: string, except?: string) => (book.value ? codeTaken(book.value, code, except) : false)
const photos = useProductPhotos(book, computed(() => product.value?.id))

/** Back to the list as it was left, the product chosen. */
const list = computed(() => ({ name: 'office-settings-section', params: { section: 'products' }, query: { ...(typeof route.query.show === 'string' ? { show: route.query.show } : {}), ...(product.value ? { chosen: product.value.id } : {}) } }))

function save(values: ProductValues) {
  error.value = undefined
  saving.mutate(values, {
    onSuccess: (id) => void router.replace({ ...list.value, query: { ...list.value.query, chosen: id } }),
    onError: (failure) => (error.value = isNotAllowed(failure) ? t('common.notAllowed') : failure instanceof RefusedError && failure.refusal === 'invalid' ? t('businessSettings.products.invalid') : t('businessSettings.products.notSaved')),
  })
}
const title = computed(() => (isNew.value ? t('businessSettings.products.newTitle') : (product.value?.name[lang.value] ?? t('businessSettings.products.editTitle'))))
</script>

<template>
  <OfficeLayout :title="title" :back="list">
    <div class="mx-auto w-full max-w-[44rem] px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] desk:px-6 desk:pt-6 desk:pb-28">
      <AsyncRegion :region="region" shape="form" @retry="retry">
        <p v-if="!isNew && !product" class="py-10 text-center text-muted">{{ t('businessSettings.products.notFound') }}</p>
        <ProductForm
          v-else
          id="product-form"
          class="ui-card rounded-lg p-4 desk:p-5"
          :product="product"
          :categories="categories"
          :taken="taken"
          :error="error"
          :photo="photos.sheet.value"
          @save="save"
          @photo="photos.pick"
          @remove-photo="photos.remove"
          @generate-photo="photos.generate"
          @answer-photo="photos.answer"
        />
      </AsyncRegion>
    </div>
    <template v-if="isNew || product" #bar>
      <AsyncButton type="submit" form="product-form" class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60" :busy="saving.isPending.value" :label="t('businessSettings.products.save')" :busy-label="t('common.saving')" />
    </template>
  </OfficeLayout>
</template>
