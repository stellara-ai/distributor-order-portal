<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { IsoDate } from '@core/ordering'
import { builtInViews, isBuiltInView, rowViews } from '@core/viewBar'
import AppIcon from '@/shared/AppIcon.vue'

import type { OfficeOrder } from '../../model'
import { builtInLabel, filterOrders, type InboxFilter, isLate } from './inbox'

/**
 * Which orders the list shows, each choice with its count. Needs a look also says,
 * in red, how many of its orders are late, so they are seen without opening it.
 * One row, the chosen choice a pill in the main color that slides to the one clicked, its name and
 * count white (owner, 2026-12-06); the others muted on the tinted track. On a phone the row scrolls
 * sideways when the choices do not fit, easing along with the pill so the chosen one stays in view.
 * The row is the person's bar: up to 5 views in their order, built in (with counts) or saved (by
 * name), then All, then Views, which opens every view. A view opened that is not on the bar shows
 * after it, chosen, until left. With Review off the row, its late count shows on Views, so late
 * orders are never out of sight.
 */
const props = defineProps<{
  orders: OfficeOrder[]
  today: IsoDate | undefined
  /** The person's bar, as shown: built-in views and saved views' ids, in their order. */
  bar: readonly string[]
  saved: readonly { id: string; name: string }[]
  savedChosen?: string
  /** While the list is swiped: where the finger is, in choices from the first (1.5 is halfway from the second to the third). */
  drag?: number
}>()
const filter = defineModel<InboxFilter>({ required: true })
const emit = defineEmits<{ openSaved: [id: string]; leaveSaved: []; views: [] }>()

const { t } = useI18n()

function lateCount(): number {
  return props.orders.filter((order) => isLate(order, props.today)).length
}

const savedName = (id: string) => props.saved.find((view) => view.id === id)?.name
/** What is open: a saved view, or a built-in one other than All. */
const openKey = computed(() => props.savedChosen ?? (filter.value === 'all' ? undefined : filter.value))
const shown = computed(() => rowViews(props.bar.filter((key) => isBuiltInView(key) || savedName(key) !== undefined), openKey.value).slice(0, -1))
/** Views not on the bar, counted on the Views pill. */
const offBar = computed(() => builtInViews.length + props.saved.length - props.bar.length)
const lateOnViews = computed(() => (shown.value.includes('needsLook') ? 0 : lateCount()))

const on = 'font-medium text-on-brand'
const off = 'font-medium text-muted hover:text-ink active:bg-tap'
/** A count beside its name: a little smaller, in the tab's own color, white on the chosen one. */
const count = 'tabular text-[0.8125rem] leading-5 font-normal opacity-75 hc:opacity-100 hc:min-w-5 hc:rounded-lg hc:bg-tap hc:px-1.5 hc:text-ink'

const track = useTemplateRef<HTMLElement>('track')
const pill = ref({ left: 0, width: 0 })
/** Only a click slides it: a key, or a count that changes a width, moves it at once. */
const slides = ref(false)
/** Choices lie under the Views button: the row scrolls and is not at its end. */
const covering = ref(false)
function measureCover() {
  const row = track.value
  covering.value = !!row && row.scrollLeft + row.clientWidth < row.scrollWidth - 1
}

/** While the list under the row is swiped, the pill follows the finger between the choices it lies between. */
function follow(at: number) {
  const choices = [...(track.value?.querySelectorAll<HTMLElement>('[aria-pressed]') ?? [])]
  const from = choices[Math.floor(at)]
  const to = choices[Math.ceil(at)] ?? from
  if (!from || !to) return
  const part = at - Math.floor(at)
  slides.value = false
  pill.value = { left: from.offsetLeft + (to.offsetLeft - from.offsetLeft) * part, width: from.offsetWidth + (to.offsetWidth - from.offsetWidth) * part }
  // The row scrolls along with the pill, so the choice being swiped to comes into sight.
  const row = track.value
  if (row && row.scrollWidth > row.clientWidth) {
    const left = Math.max(0, Math.min(row.scrollWidth - row.clientWidth, pill.value.left - (row.clientWidth - pill.value.width) / 2))
    row.scrollTo({ left, behavior: 'instant' })
  }
}

function place() {
  if (props.drag !== undefined) return follow(props.drag)
  const chosen = track.value?.querySelector<HTMLElement>('[aria-pressed="true"]')
  if (chosen) pill.value = { left: chosen.offsetLeft, width: chosen.offsetWidth }
  measureCover()
}

function choose(choice: InboxFilter, event: MouseEvent) {
  slides.value = event.detail > 0
  // The view already picked, from a saved view on it (All): the saved view's search is let go.
  if (props.savedChosen && choice === filter.value) emit('leaveSaved')
  else filter.value = choice
}
function chooseSaved(id: string, event: MouseEvent) {
  slides.value = event.detail > 0
  emit('openSaved', id)
}

/** The chosen choice stays in view in a row that scrolls. */
function showChosen() {
  // After the row has its widths: centered where it can be, never scrolling the page itself.
  requestAnimationFrame(() => {
    const row = track.value
    const chosen = row?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!row || !chosen || row.scrollWidth <= row.clientWidth) return
    const left = Math.max(0, Math.min(row.scrollWidth - row.clientWidth, chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2))
    const eases = slides.value && !matchMedia('(prefers-reduced-motion: reduce)').matches
    row.scrollTo({ left, behavior: eases ? 'smooth' : 'instant' })
  })
}

let observer: ResizeObserver | undefined
// The choices' own widths change with their counts, the language and the text size; saved views come later.
const observeChoices = () => {
  observer?.disconnect()
  for (const choice of track.value?.querySelectorAll('button') ?? []) observer?.observe(choice)
  // The row itself, for the window's width: it changes what lies under Views, not a choice's width.
  if (track.value) observer?.observe(track.value)
}

watch([filter, () => props.savedChosen, () => shown.value.map((key) => `${key}:${savedName(key) ?? ''}`).join('|')], async () => {
  await nextTick()
  observeChoices()
  place()
  showChosen()
})

watch(
  () => props.drag,
  (at) => {
    if (at === undefined) place()
    else follow(at)
  },
)

onMounted(() => {
  place()
  showChosen()
  // Watching a choice again reports its size once: only a width that really changed stops a slide under way.
  const widths = new WeakMap<Element, number>()
  observer = new ResizeObserver((entries) => {
    const resized = entries.filter((entry) => {
      if (entry.target === track.value) return false
      const was = widths.get(entry.target)
      widths.set(entry.target, entry.contentRect.width)
      return was !== undefined && was !== entry.contentRect.width
    })
    if (resized.length > 0) slides.value = false
    place()
    showChosen()
  })
  observeChoices()
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <!-- Views stays at the end, outside the part that scrolls, so it is always in sight on a phone. -->
  <div class="ui-segmented flex items-stretch gap-1 p-1" role="group" :aria-label="t('office.filters.label')">
    <div ref="track" class="scroll-fade-x relative flex min-w-0 gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" @scroll.passive="measureCover">
      <span
        aria-hidden="true"
        class="absolute inset-y-0 left-0 rounded-lg bg-brand"
        :class="slides ? '[transition:translate_200ms_ease-out,width_200ms_ease-out]' : ''"
        :style="{ width: `${pill.width}px`, translate: `${pill.left}px 0` }"
      />
      <template v-for="key in shown" :key="key">
        <button
          v-if="isBuiltInView(key)"
          type="button"
          class="pressable relative flex min-h-11 pointer-fine:min-h-8 shrink-0 items-center justify-center gap-x-1.5 rounded-lg px-3 py-1 text-[0.9375rem] whitespace-nowrap transition-colors duration-200 motion-reduce:transition-none"
          :class="filter === key && !savedChosen ? on : off"
          :aria-pressed="filter === key && !savedChosen"
          @click="choose(key, $event)"
        >
          <span>{{ builtInLabel(key, t) }}</span>
          <span :class="count">{{ filterOrders(orders, key, today).length }}</span>
          <span v-if="key === 'needsLook' && lateCount() > 0" class="tabular rounded-lg text-[0.8125rem] leading-5 font-semibold hc:bg-problem-tint hc:px-1.5" :class="filter === key && !savedChosen ? 'text-on-brand' : 'text-problem'">
            {{ t('office.filters.late', lateCount()) }}
          </span>
        </button>
        <button
          v-else
          type="button"
          class="pressable relative flex min-h-11 pointer-fine:min-h-8 max-w-[12rem] shrink-0 items-center justify-center rounded-lg px-3 py-1 text-[0.9375rem] whitespace-nowrap transition-colors duration-200 motion-reduce:transition-none"
          :class="savedChosen === key ? on : off"
          :aria-pressed="savedChosen === key"
          :title="savedName(key)"
          @click="chooseSaved(key, $event)"
        >
          <span class="truncate">{{ savedName(key) }}</span>
        </button>
      </template>
      <button
        type="button"
        class="pressable relative flex min-h-11 pointer-fine:min-h-8 shrink-0 items-center justify-center gap-x-1.5 rounded-lg px-3 py-1 text-[0.9375rem] whitespace-nowrap transition-colors duration-200 motion-reduce:transition-none"
        :class="filter === 'all' && !savedChosen ? on : off"
        :aria-pressed="filter === 'all' && !savedChosen"
        @click="choose('all', $event)"
      >
        <span>{{ builtInLabel('all', t) }}</span>
        <span :class="count">{{ filterOrders(orders, 'all', today).length }}</span>
      </button>
    </div>
    <button
      type="button"
      class="ui-segmented-cap pressable relative flex min-h-11 min-w-11 pointer-fine:min-h-8 pointer-fine:min-w-8 shrink-0 items-center justify-center gap-x-1.5 rounded-lg px-2.5 py-1 text-[0.9375rem] font-medium whitespace-nowrap"
      :data-covering="covering"
      aria-haspopup="dialog"
      @click="emit('views')"
    >
      <span class="sr-only">{{ t('views.menu') }}</span>
      <span v-if="offBar > 0" :class="count">{{ offBar }}</span>
      <span v-if="lateOnViews > 0" class="tabular rounded-lg text-[0.8125rem] leading-5 font-semibold text-problem hc:bg-problem-tint hc:px-1.5">
        {{ t('office.filters.late', lateOnViews) }}
      </span>
      <AppIcon name="chevron-down" :size="20" />
    </button>
  </div>
</template>
