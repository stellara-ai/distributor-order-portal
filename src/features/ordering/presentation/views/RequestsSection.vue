<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import RequestRow from '../components/RequestRow.vue'
import { useSendState } from './sendState'
import { useOrder } from './useOrder'

/**
 * What the order asks the office for, at the top of Products on a phone or tablet, where the order is
 * not in view. A desktop shows them in the order beside the list, changed there (owner, 2026-12-10).
 */
defineProps<{ heldNote: (id: string) => string | undefined }>()
const editing = defineModel<string | undefined>('editing')

const { t } = useI18n()
const order = useOrder()
const sendState = useSendState(order)

function close(requestId: string) {
  editing.value = undefined
  order.finishRequest(requestId)
}
</script>

<template>
  <section v-if="order.requests.value.length > 0" class="ui-card mx-3 mt-4 overflow-hidden rounded-lg max-sm:mx-1.5 max-sm:mt-1 sm:mx-0 desk:hidden" aria-labelledby="requests-heading">
    <h2 id="requests-heading" class="quiet-label px-4 pt-2.5 pb-1 font-semibold max-sm:px-2.5 hc:bg-brand-tint hc:py-1.5 hc:text-ink desk:px-3">
      {{ t('order.request.heading') }}
    </h2>
    <ul>
      <RequestRow
        v-for="request in order.requests.value"
        :key="request.id"
        :request="request"
        :locked="sendState.held.value"
        :editing="editing === request.id"
        :held-note="heldNote(request.id)"
        @change="order.setRequestQuantity(request.id, $event, editing === request.id)"
        @edit="editing = request.id"
        @close="close(request.id)"
      />
    </ul>
  </section>
</template>
