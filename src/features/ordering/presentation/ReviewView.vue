<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { useFormat } from '@/app/format'
import AppIcon from '@/shared/AppIcon.vue'
import { useSubmitOrder } from '../data/queries'
import ColumnHeader from './ColumnHeader.vue'
import ConfirmLocationDialog from './ConfirmLocationDialog.vue'
import { useConnection } from './connection'
import ListStatus from './ListStatus.vue'
import NumberPad from './NumberPad.vue'
import OrderLayout from './OrderLayout.vue'
import ProductRow from './ProductRow.vue'
import QuantityControl from './QuantityControl.vue'
import { useOrder } from './useOrder'

const { t } = useI18n()
const router = useRouter()
const format = useFormat()
const order = useOrder()
const online = useConnection()
const submit = useSubmitOrder()

const editing = ref<string>()

const loading = computed(() => order.session.isPending.value || order.catalog.isPending.value)
const failed = computed(() => order.session.isError.value || order.catalog.isError.value)

const note = computed({
  get: () => order.draft.value?.note ?? '',
  set: (value: string) => order.locationId.value && order.drafts.setNote(order.locationId.value, value),
})

const actionLabel = computed(() => {
  if (submit.isPending.value) return t('order.sending')
  if (submit.isError.value) return t('order.retry')
  return t('order.send')
})

const hint = computed(() => {
  if (!online.value) return t('order.sendOffline')
  if (submit.isError.value) return t('order.sendFailed')
  return undefined
})

const confirmDialog = ref<InstanceType<typeof ConfirmLocationDialog>>()

/** People who can order for several locations confirm the location before the first attempt. */
function send() {
  const canSwitch = order.locations.value.length > 1
  if (canSwitch && !submit.isError.value) confirmDialog.value?.open()
  else sendNow()
}

function sendNow() {
  const locationId = order.locationId.value
  const draft = order.draft.value
  const deliveryDate = order.deliveryDate.value
  if (!locationId || !draft || !deliveryDate || order.isEmpty.value) return
  submit.mutate(
    {
      submitKey: draft.submitKey,
      locationId,
      deliveryDate,
      note: draft.note.trim(),
      lines: order.lines.value.map(({ product, quantity }) => ({ productId: product.id, quantity })),
      requests: draft.requests.map((request) => ({ ...request })),
    },
    {
      onSuccess: (sent) => {
        order.drafts.clear(locationId)
        router.replace({ name: 'order-sent', params: { reference: sent.reference } })
      },
    },
  )
}

function retry() {
  order.session.refetch()
  order.catalog.refetch()
}

// A request set to zero leaves the order, so its pad closes with it.
function setRequestQuantity(requestId: string, quantity: number) {
  if (!order.locationId.value) return
  order.drafts.setRequestQuantity(order.locationId.value, requestId, quantity)
  if (quantity === 0 && editing.value === requestId) editing.value = undefined
}

function chooseDay(day: string) {
  if (order.locationId.value) order.drafts.setDeliveryDate(order.locationId.value, day)
}
</script>

<template>
  <OrderLayout
    :title="t('order.reviewTitle')"
    :back="{ name: 'order-usual' }"
    :action-label="actionLabel"
    :action-disabled="order.isEmpty.value || !online"
    :action-busy="submit.isPending.value"
    :action-hint="hint"
    :action-detail="order.location.value?.name"
    @action="send"
  >
    <ListStatus v-if="loading || failed" :failed="failed" @retry="retry" />
    <div v-else-if="order.isEmpty.value" class="px-4 py-12 text-center lg:px-0">
      <p class="text-lg font-semibold">{{ t('order.reviewEmpty') }}</p>
      <RouterLink
        :to="{ name: 'order-usual' }"
        class="pressable mt-4 inline-flex h-12 items-center rounded-xl bg-brand px-6 font-bold text-on-brand active:bg-brand-press"
      >
        {{ t('order.backToUsual') }}
      </RouterLink>
    </div>
    <template v-else>
      <section class="border-b border-line px-4 py-4 lg:px-0" aria-labelledby="delivery-heading">
        <p class="text-sm font-bold tracking-wide text-muted uppercase">{{ t('order.deliveryTo') }}</p>
        <h2 id="delivery-heading" class="mt-1 text-2xl leading-tight font-bold [overflow-wrap:anywhere]">
          {{ order.location.value?.name }}
        </h2>
        <p class="text-sm text-muted [overflow-wrap:anywhere]">{{ order.location.value?.clientName }}</p>
        <p class="mt-4 text-sm font-bold tracking-wide text-muted uppercase">{{ t('order.deliveryDay') }}</p>
        <div class="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6" role="radiogroup" :aria-label="t('order.deliveryDay')">
          <button
            v-for="day in order.deliveryChoices.value"
            :key="day"
            type="button"
            role="radio"
            :aria-checked="day === order.deliveryDate.value"
            class="pressable flex min-h-14 flex-col items-center justify-center rounded-xl border px-1 py-1.5"
            :class="day === order.deliveryDate.value ? 'border-brand bg-brand text-on-brand' : 'border-line text-ink active:bg-well'"
            @click="chooseDay(day)"
          >
            <span class="text-sm font-semibold">{{ format.weekday(day) }}</span>
            <span class="tabular text-base font-bold">{{ format.dayOfMonth(day) }}</span>
          </button>
        </div>
      </section>

      <ColumnHeader v-if="order.lines.value.length > 0" />
      <ul>
        <ProductRow
          v-for="line in order.lines.value"
          :key="line.product.id"
          :product="line.product"
          :quantity="line.quantity"
          :last-quantity="order.lastQuantities.value.get(line.product.id)"
          :editing="editing === line.product.id"
          :show-photo="order.showPhotos.value"
          @change="order.setQuantity(line.product.id, $event)"
          @edit="editing = line.product.id"
          @close="editing = undefined"
        />
      </ul>

      <section v-if="order.requests.value.length > 0" class="mt-2">
        <h2 class="bg-brand-tint px-4 py-1.5 text-xs font-bold tracking-wide uppercase lg:px-3">
          {{ t('order.request.heading') }}
        </h2>
        <ul>
          <li
            v-for="request in order.requests.value"
            :key="request.id"
            class="border-b border-line px-4 py-2 lg:px-3"
            :class="editing === request.id ? 'bg-brand-tint' : ''"
          >
            <div class="grid grid-cols-[minmax(0,1fr)_9rem] items-center gap-x-2">
              <div class="min-w-0 py-1">
                <p class="font-semibold [overflow-wrap:anywhere]">{{ request.text }}</p>
                <p class="text-sm text-muted">{{ t('order.request.notPriced') }}</p>
              </div>
              <QuantityControl
                :quantity="request.quantity"
                :label="request.text"
                :editing="editing === request.id"
                @change="setRequestQuantity(request.id, $event)"
                @type="editing = editing === request.id ? undefined : request.id"
              />
            </div>
            <NumberPad
              v-if="editing === request.id"
              :value="Math.round(request.quantity / 1000)"
              @change="setRequestQuantity(request.id, $event * 1000)"
              @done="editing = undefined"
            />
          </li>
        </ul>
      </section>

      <p
        v-if="order.summary.value.unpricedCount > 0"
        class="mx-4 mt-4 flex items-start gap-2 rounded-lg bg-waiting-tint px-3 py-2 text-sm text-waiting lg:mx-0"
      >
        <AppIcon name="alert" :size="20" />
        <span>{{ t('order.summary.unpricedNote', order.summary.value.unpricedCount) }}</span>
      </p>

      <label class="mt-4 block px-4 lg:px-0">
        <span class="text-sm font-bold tracking-wide text-muted uppercase">{{ t('order.noteLabel') }}</span>
        <textarea
          v-model="note"
          rows="3"
          maxlength="500"
          class="mt-2 block w-full rounded-xl border border-line-strong px-3 py-2 text-base focus:outline-none focus-visible:ring-3 focus-visible:ring-brand"
          :placeholder="t('order.notePlaceholder')"
        />
      </label>

      <p v-if="submit.isError.value" class="mx-4 mt-4 flex items-start gap-2 rounded-lg bg-problem-tint px-3 py-2 text-sm font-semibold text-problem lg:mx-0" role="alert">
        <AppIcon name="alert" :size="20" />
        <span>{{ t('order.sendFailedLong') }}</span>
      </p>

      <ConfirmLocationDialog
        v-if="order.location.value && order.deliveryDate.value"
        ref="confirmDialog"
        :location="order.location.value"
        :delivery-day="format.day(order.deliveryDate.value, 'long')"
        :product-count="order.summary.value.productCount + order.requests.value.length"
        :total="order.summary.value.total"
        @confirm="sendNow"
      />
    </template>
  </OrderLayout>
</template>
