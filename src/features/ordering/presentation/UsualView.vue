<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import type { Thousandths } from '@core/money'

import type { AppLocale } from '@/app/i18n'
import AppIcon from '@/shared/AppIcon.vue'
import CategoryBand from './CategoryBand.vue'
import ColumnHeader from './ColumnHeader.vue'
import ListStatus from './ListStatus.vue'
import OrderLayout from './OrderLayout.vue'
import ProductRow from './ProductRow.vue'
import RequestRow from './RequestRow.vue'
import ViewSwitch from './ViewSwitch.vue'
import { groupByCategory } from './search'
import { useSendState } from './sendState'
import { useOrder } from './useOrder'
import { quantitiesFromLastTime, sameQuantities } from './usual'

const { t, locale } = useI18n()
const router = useRouter()
const order = useOrder()
const sendState = useSendState(order)

const editing = ref<string>()

/**
 * "Same as last time": about seven products in ten repeat from one order to the next,
 * so an empty order can start from every usual product at its last quantity, in one
 * tap. Never filled without being asked. Undo is offered until the order changes.
 */
const lastTime = computed(() => quantitiesFromLastTime(order.lastQuantities.value, (id) => order.productsById.value.has(id)))
const canFill = computed(() => order.isEmpty.value && Object.keys(lastTime.value).length > 0 && !sendState.locked.value)
const filled = ref<{ locationId: string; quantities: Record<string, Thousandths> }>()
const canUndoFill = computed(
  () =>
    filled.value !== undefined &&
    filled.value.locationId === order.locationId.value &&
    !sendState.locked.value &&
    sameQuantities(order.draft.value?.quantities ?? {}, filled.value.quantities),
)

function fill() {
  const locationId = order.locationId.value
  if (!locationId || !canFill.value) return
  const quantities = lastTime.value
  order.drafts.replaceQuantities(locationId, quantities)
  filled.value = { locationId, quantities }
}

function undoFill() {
  if (!filled.value || !canUndoFill.value) return
  order.drafts.replaceQuantities(filled.value.locationId, {})
  filled.value = undefined
}

/**
 * Products added from the full list that are not on this location's usual list,
 * shown first so everything in the order is on this screen. A row being typed
 * at zero stays until its pad closes.
 */
const added = computed(() =>
  (order.catalog.data.value?.products ?? []).filter(
    (product) =>
      !order.lastQuantities.value.has(product.id) &&
      (order.quantityOf(product.id) > 0 || editing.value === product.id),
  ),
)

function closeRequest(requestId: string) {
  editing.value = undefined
  order.finishRequest(requestId)
}

const groups = computed(() => {
  const catalog = order.catalog.data.value
  if (!catalog) return []
  const usualProducts = catalog.products.filter((product) => order.lastQuantities.value.has(product.id))
  return groupByCategory(usualProducts, catalog.categories)
})

const loading = computed(() => order.session.isPending.value || order.catalog.isPending.value || order.usual.isPending.value)
const failed = computed(() => order.session.isError.value || order.catalog.isError.value || order.usual.isError.value)

// A location that has not ordered yet starts on the full catalog.
watch(
  () => order.usual.data.value,
  (usual) => {
    if (usual && usual.length === 0) router.replace({ name: 'order-catalog' })
  },
  { immediate: true },
)


function retry() {
  order.session.refetch()
  order.catalog.refetch()
  order.usual.refetch()
}
</script>

<template>
  <OrderLayout
    :title="t('order.usualTitle')"
    title-hidden
    :action-label="t('order.review')"
    :action-disabled="order.isEmpty.value"
    @action="router.push({ name: 'order-review' })"
  >
    <div class="space-y-3 px-4 py-3 desk:px-0">
      <ViewSwitch current="usual" />
      <RouterLink
        :to="{ name: 'order-catalog', query: { search: '1' } }"
        class="pressable flex h-12 items-center gap-2 rounded-xl border border-line-strong px-3 text-base text-muted active:bg-well"
      >
        <AppIcon name="search" :size="20" />
        <span>{{ t('order.searchAll') }}</span>
      </RouterLink>
      <button
        v-if="canFill"
        type="button"
        class="pressable flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-brand bg-ground px-4 font-bold text-brand-text active:bg-brand-tint"
        @click="fill"
      >
        <AppIcon name="repeat" :size="20" />
        <span>{{ t('order.sameAsLast') }}</span>
      </button>
      <p
        v-else-if="canUndoFill && filled"
        class="flex min-h-12 items-center justify-between gap-3 rounded-xl bg-brand-tint py-0.5 pr-1 pl-4 text-sm font-semibold"
        role="status"
      >
        <span>{{ t('order.filledFromLast', Object.keys(filled.quantities).length) }}</span>
        <button
          type="button"
          class="pressable min-h-11 shrink-0 rounded-lg px-3 font-bold text-brand-text underline underline-offset-4 active:bg-ground/60"
          @click="undoFill"
        >
          {{ t('order.undoFill') }}
        </button>
      </p>
    </div>
    <ColumnHeader />
    <ListStatus v-if="loading || failed" :failed="failed" @retry="retry" />
    <template v-else>
      <section v-if="added.length > 0 || order.requests.value.length > 0" aria-labelledby="added-heading">
        <h2 id="added-heading" class="bg-brand-tint px-4 py-1.5 text-xs font-bold tracking-wide text-ink uppercase desk:px-3">
          {{ t('order.addedHeading') }}
        </h2>
        <ul>
          <ProductRow
            v-for="product in added"
            :key="product.id"
            :product="product"
            :quantity="order.quantityOf(product.id)"
            :editing="editing === product.id"
            :show-photo="order.showPhotos.value"
            @change="order.setQuantity(product.id, $event)"
            @edit="editing = product.id"
            @close="editing = undefined"
          />
          <RequestRow
            v-for="request in order.requests.value"
            :key="request.id"
            :request="request"
            :editing="editing === request.id"
            @change="order.setRequestQuantity(request.id, $event, editing === request.id)"
            @edit="editing = request.id"
            @close="closeRequest(request.id)"
          />
        </ul>
      </section>
      <section v-for="group in groups" :key="group.category.id">
        <CategoryBand :name="group.category.name[locale as AppLocale]" />
        <ul>
          <ProductRow
            v-for="product in group.products"
            :key="product.id"
            :product="product"
            :quantity="order.quantityOf(product.id)"
            :last-quantity="order.lastQuantities.value.get(product.id)"
            :editing="editing === product.id"
            :show-photo="order.showPhotos.value"
            @change="order.setQuantity(product.id, $event)"
            @edit="editing = product.id"
            @close="editing = undefined"
          />
        </ul>
      </section>
      <div class="px-4 py-6 desk:px-0">
        <RouterLink
          :to="{ name: 'order-catalog' }"
          class="pressable flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line-strong px-4 font-semibold active:bg-well"
        >
          <AppIcon name="search" :size="20" />
          <span>{{ t('order.browseAll') }}</span>
        </RouterLink>
      </div>
    </template>
  </OrderLayout>
</template>
