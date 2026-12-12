<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { AppLocale } from '@/shared/i18n'
import CategoryBand from '../components/CategoryBand.vue'
import ProductRow from '../components/ProductRow.vue'
import ProductTile from '../components/ProductTile.vue'
import type { CategoryGroup } from './search'
import { useOrder } from './useOrder'

/**
 * The products of Your usual and All products, by category: rows in a card per category, or, in the
 * Pictures view, a heading and the products' picture cards in a grid of two to four columns.
 */
const props = withDefaults(
  defineProps<{
    groups: CategoryGroup[]
    pictures: boolean
    locked: boolean
    heldNote: (id: string) => string | undefined
    /** Gives each section an id, for a link to its category. */
    anchored?: boolean
  }>(),
  { anchored: false },
)
const editing = defineModel<string | undefined>('editing')

const { locale } = useI18n()
const order = useOrder()
const sectionId = (id: string) => (props.anchored ? `category-${id}` : undefined)
</script>

<template>
  <template v-if="pictures">
    <section v-for="group in groups" :id="sectionId(group.category.id)" :key="group.category.id" class="mt-5 scroll-mt-[calc(2.25rem+env(safe-area-inset-top,0px))] px-4 desk:px-0">
      <h2 class="quiet-label mb-2">{{ group.category.name[locale as AppLocale] }}</h2>
      <!-- Measured on the list, not the screen (owner, 2026-12-11): three on a small desktop, four on a full one. -->
      <ul class="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] items-stretch gap-3 @min-[34rem]/olist:grid-cols-3 @min-[46rem]/olist:grid-cols-4">
        <ProductTile
          v-for="product in group.products"
          :key="product.id"
          :product="product"
          :quantity="order.quantityOf(product.id)"
          :usual-quantity="order.usualQuantities.value.get(product.id)"
          :locked="locked"
          :editing="editing === product.id"
          :held-note="heldNote(product.id)"
          @change="order.setQuantity(product.id, $event)"
          @edit="editing = product.id"
          @close="editing = undefined"
        />
      </ul>
    </section>
  </template>
  <template v-else>
    <section
      v-for="group in groups"
      :id="sectionId(group.category.id)"
      :key="group.category.id"
      class="ui-card overflow-hidden rounded-lg mx-3 mt-4 max-sm:mx-1.5 max-sm:mt-1 scroll-mt-[calc(2.25rem+env(safe-area-inset-top,0px))] sm:mx-0 desk:mt-3 desk:overflow-visible desk:rounded-none desk:border-0 desk:bg-transparent desk:shadow-none"
    >
      <CategoryBand :name="group.category.name[locale as AppLocale]" />
      <ul>
        <ProductRow
          v-for="product in group.products"
          :key="product.id"
          :product="product"
          :quantity="order.quantityOf(product.id)"
          :usual-quantity="order.usualQuantities.value.get(product.id)"
          :locked="locked"
          :editing="editing === product.id"
          :show-photo="order.showPhotos.value"
          :held-note="heldNote(product.id)"
          @change="order.setQuantity(product.id, $event)"
          @edit="editing = product.id"
          @close="editing = undefined"
        />
      </ul>
    </section>
  </template>
</template>
