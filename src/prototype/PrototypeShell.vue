<script setup lang="ts">
import { useQueryClient } from '@tanstack/vue-query'
import { computed, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import * as z from 'zod'

import { readStored, writeStored } from '@/shared/deviceStorage'
import { browserConnection, connectionKey } from '@/shared/connection'
import { type TestBrandId, testBrandIds, useTestBrand } from './common'
import { type DatasetId, datasetIds } from './fixtures'
import PrototypeSources from './PrototypeSources.vue'
import RouteStage from '@/shared/RouteStage.vue'
import { clearPrototypeData } from './reset'

/**
 * The prototype's frame: invented data in place of the business's, and a small
 * panel (break-ui) to switch to the worst case, a new location, a failed send,
 * no connection, or a business's hard colors (each bar and count must still read). The settings are kept on the device, so moving between
 * screens or reloading keeps them; a link such as ?data=worst sets them.
 * Local and staging builds only.
 */
const { t } = useI18n()
const route = useRoute()

const storageKey = 'order-portal.prototype.v1'
const settingsSchema = z.object({
  dataset: z.enum(datasetIds as [DatasetId, ...DatasetId[]]),
  failFirstSend: z.boolean(),
  simulateOffline: z.boolean(),
  brand: z.enum(testBrandIds as [TestBrandId, ...TestBrandId[]]).default('base'),
})
type Settings = z.infer<typeof settingsSchema>

function fromLink(stored: Settings): Settings {
  const { data, send, offline, brand } = route.query
  return {
    brand: settingsSchema.shape.brand.safeParse(brand).success && brand !== undefined ? (brand as TestBrandId) : stored.brand,
    dataset: settingsSchema.shape.dataset.safeParse(data).success ? (data as DatasetId) : stored.dataset,
    failFirstSend: send === undefined ? stored.failFirstSend : send === 'fail',
    simulateOffline: offline === undefined ? stored.simulateOffline : offline === '1',
  }
}

const settings = ref<Settings>(
  fromLink(readStored(storageKey, settingsSchema) ?? { dataset: 'demo', failFirstSend: false, simulateOffline: false, brand: 'base' }),
)
watch(settings, (value) => writeStored(storageKey, value), { deep: true, immediate: true })

// The business's colors come with its data: a new choice is read again on every screen.
const queryClient = useQueryClient()
useTestBrand(settings.value.brand)
watch(
  () => settings.value.brand,
  (brand) => {
    useTestBrand(brand)
    void queryClient.invalidateQueries()
  },
)

const dataset = computed(() => settings.value.dataset)
const failFirstSend = computed(() => settings.value.failFirstSend)
const simulateOffline = computed(() => settings.value.simulateOffline)

const browserOnline = browserConnection()
const online = computed(() => browserOnline.value && !simulateOffline.value)
provide(connectionKey, online)

const panelOpen = ref(false)

// The strip sits above the app, so a screen sized to the window (the office's desk)
// subtracts its height, read from --prototype-strip. The real app has no strip.
const strip = ref<HTMLElement>()
let observer: ResizeObserver | undefined
let stripFrame: number | undefined
let stripHeight = -1
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    const height = entry?.borderBoxSize[0]?.blockSize ?? 0
    if (height === stripHeight) return
    stripHeight = height
    if (stripFrame !== undefined) cancelAnimationFrame(stripFrame)
    stripFrame = requestAnimationFrame(() => {
      stripFrame = undefined
      document.documentElement.style.setProperty('--prototype-strip', `${stripHeight}px`)
    })
  })
  if (strip.value) observer.observe(strip.value)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  if (stripFrame !== undefined) cancelAnimationFrame(stripFrame)
  document.documentElement.style.removeProperty('--prototype-strip')
})
const onOffice = computed(() => route.path.startsWith('/office'))

const datasetLabels = computed<Record<DatasetId, string>>(() => ({
  demo: t('prototype.data.demo'),
  worst: t('prototype.data.worst'),
  new: t('prototype.data.new'),
  one: t('prototype.data.one'),
}))

const brandLabels = computed<Record<TestBrandId, string>>(() => ({
  base: t('prototype.brand.base'),
  black: t('prototype.brand.black'),
  white: t('prototype.brand.white'),
  yellow: t('prototype.brand.yellow'),
  red: t('prototype.brand.red'),
  blue: t('prototype.brand.blue'),
  warm: t('prototype.brand.warm'),
}))

function reset() {
  clearPrototypeData(globalThis.localStorage)
  globalThis.location.reload()
}

const segment = 'flex h-9 items-center rounded-lg px-2.5 text-[13px] font-medium'
const activeSegment = 'bg-white text-neutral-900 shadow-sm'
const idleSegment = 'text-neutral-600'
</script>

<template>
  <!-- Above the app, out of the design under test: plain, neutral, obviously not part of it. -->
  <div ref="strip" class="border-b border-neutral-300 bg-neutral-100 px-2 pt-[env(safe-area-inset-top,0px)] font-sans text-neutral-800">
    <button
      type="button"
      class="flex h-8 items-center gap-1 px-2 text-[13px] font-medium text-neutral-600"
      :aria-expanded="panelOpen"
      @click="panelOpen = !panelOpen"
    >
      {{ panelOpen ? t('prototype.hide') : t('prototype.title') }}
    </button>
    <div v-if="panelOpen" class="max-w-md px-2 pb-3" role="region" :aria-label="t('prototype.title')">
      <p class="text-xs font-semibold text-neutral-500 uppercase">{{ t('prototype.dataLabel') }}</p>
      <div class="mt-1 flex flex-wrap gap-1 rounded-lg bg-neutral-200 p-1">
        <button
          v-for="id in datasetIds"
          :key="id"
          type="button"
          :class="[segment, dataset === id ? activeSegment : idleSegment]"
          :aria-pressed="dataset === id"
          @click="settings.dataset = id"
        >
          {{ datasetLabels[id] }}
        </button>
      </div>
      <p class="mt-3 text-xs font-semibold text-neutral-500 uppercase">{{ t('prototype.sendLabel') }}</p>
      <div class="mt-1 flex gap-1 rounded-lg bg-neutral-200 p-1">
        <button type="button" :class="[segment, !failFirstSend ? activeSegment : idleSegment]" :aria-pressed="!failFirstSend" @click="settings.failFirstSend = false">
          {{ t('prototype.send.works') }}
        </button>
        <button type="button" :class="[segment, failFirstSend ? activeSegment : idleSegment]" :aria-pressed="failFirstSend" @click="settings.failFirstSend = true">
          {{ t('prototype.send.failsOnce') }}
        </button>
      </div>
      <p class="mt-3 text-xs font-semibold text-neutral-500 uppercase">{{ t('prototype.brandLabel') }}</p>
      <div class="mt-1 flex flex-wrap gap-1 rounded-lg bg-neutral-200 p-1">
        <button
          v-for="id in testBrandIds"
          :key="id"
          type="button"
          :class="[segment, settings.brand === id ? activeSegment : idleSegment]"
          :aria-pressed="settings.brand === id"
          @click="settings.brand = id"
        >
          {{ brandLabels[id] }}
        </button>
      </div>
      <p class="mt-3 text-xs font-semibold text-neutral-500 uppercase">{{ t('prototype.connectionLabel') }}</p>
      <div class="mt-1 flex gap-1 rounded-lg bg-neutral-200 p-1">
        <button type="button" :class="[segment, !simulateOffline ? activeSegment : idleSegment]" :aria-pressed="!simulateOffline" @click="settings.simulateOffline = false">
          {{ t('prototype.connection.online') }}
        </button>
        <button type="button" :class="[segment, simulateOffline ? activeSegment : idleSegment]" :aria-pressed="simulateOffline" @click="settings.simulateOffline = true">
          {{ t('prototype.connection.offline') }}
        </button>
      </div>
      <p class="mt-3 text-xs font-semibold text-neutral-500 uppercase">{{ t('prototype.screensLabel') }}</p>
      <div class="mt-1 flex gap-1 rounded-lg bg-neutral-200 p-1">
        <RouterLink :to="{ name: 'order-usual' }" :class="[segment, onOffice ? idleSegment : activeSegment]">
          {{ t('prototype.screens.chef') }}
        </RouterLink>
        <RouterLink :to="{ name: 'office-inbox' }" :class="[segment, onOffice ? activeSegment : idleSegment]">
          {{ t('prototype.screens.office') }}
        </RouterLink>
      </div>
      <button type="button" class="mt-3 flex h-9 items-center rounded-lg border border-neutral-400 bg-white px-3 text-[13px] font-medium text-neutral-900 hover:bg-neutral-200" @click="reset">
        {{ t('prototype.reset') }}
      </button>
      <p class="mt-3 text-xs text-neutral-500">{{ t('prototype.note') }}</p>
    </div>
  </div>
  <PrototypeSources
    :key="`${dataset}-${failFirstSend}`"
    :dataset="dataset"
    :fail-first-send="failFirstSend"
    :is-offline="() => !online"
  >
    <RouteStage :level="1" />
  </PrototypeSources>

</template>
