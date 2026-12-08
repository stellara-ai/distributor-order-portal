<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'

import { type Suggestion, queryOf, suggestionsFor } from '@core/orderSearch'
import OrderFindDrawer from '../components/OrderFindDrawer.vue'
import { useClientsQuery, useOfficeSessionQuery, useRoutesQuery } from '../../data/queries'
import { findAsked } from './actionFind'
import { useJumpToOrder } from './useJumpToOrder'

/**
 * The Action Center's search on a touch screen: the shared full-screen drawer, the field at its top
 * and the keyboard under what it may mean, as on All (an order, an invoice, a client, a location,
 * everything holding it). An order or invoice that names one order opens it; anything else opens
 * All searched for it. Placed beside the screen's tools, so it outlives
 * the Action Center it opens from.
 */
const drawer = useTemplateRef('drawer')
const router = useRouter()
const session = useOfficeSessionQuery()
const { jumpTo } = useJumpToOrder(() => session.data.value?.today)

const clientsRead = useClientsQuery()
const routesRead = useRoutesQuery()
const suggest = (typed: string) =>
  suggestionsFor(typed, { clients: (clientsRead.data.value ?? []).map(({ id, name }) => ({ id, name })), locations: routesRead.data.value?.locations ?? [] })

watch(findAsked, () => drawer.value?.open())

async function pick(picked: Suggestion) {
  if (await jumpTo(picked)) return
  // The lookup failed: All, searched for the same, says so in its own words, with Try again.
  const words = picked.kind === 'order' || picked.kind === 'invoice' ? picked.number : picked.kind === 'words' ? picked.words : picked.name
  await router.push({ name: 'office-all', query: { view: 'all', ...queryOf({ statuses: [], sort: 'delivery', descending: true, words }) } })
}
</script>

<template>
  <OrderFindDrawer ref="drawer" :suggest="suggest" @pick="pick" />
</template>
