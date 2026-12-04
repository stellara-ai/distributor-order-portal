<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { IsoDate } from '@core/ordering'

import type { OfficeOrder } from '../../model'
import { filterOrders, type InboxFilter, inboxFilters, isLate } from './inbox'

/**
 * Which orders the list shows, each choice with its count. Needs a look also says,
 * in red, how many of its orders are late, so they are seen without opening it.
 * One row: on a phone it scrolls sideways when the four do not fit (the chosen one always in
 * view); where there is room, the chosen choice is a pill that slides to the one clicked.
 * The office's saved views follow the four, by name and without a count; one chosen, none of the
 * four is.
 */
const props = defineProps<{ orders: OfficeOrder[]; today: IsoDate | undefined; saved?: readonly { id: string; name: string }[]; savedChosen?: string }>()
const filter = defineModel<InboxFilter>({ required: true })
const emit = defineEmits<{ openSaved: [id: string]; leaveSaved: [] }>()

const { t } = useI18n()

function lateCount(): number {
  return props.orders.filter((order) => isLate(order, props.today)).length
}

function label(choice: InboxFilter): string {
  if (choice === 'ready') return t('office.filters.ready')
  if (choice === 'needsLook') return t('office.filters.needsLook')
  if (choice === 'confirmed') return t('office.filters.confirmed')
  return t('office.filters.all')
}

const on = 'text-ink @max-[36rem]/app:bg-thumb @max-[36rem]/app:shadow-chosen'
const off = 'text-muted hover:text-ink active:bg-tap'

const track = useTemplateRef<HTMLElement>('track')
const pill = ref({ left: 0, width: 0 })
/** Only a click slides it: a key, or a count that changes a width, moves it at once. */
const slides = ref(false)

function place() {
  const chosen = track.value?.querySelector<HTMLElement>('[aria-pressed="true"]')
  if (chosen) pill.value = { left: chosen.offsetLeft, width: chosen.offsetWidth }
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
    row.scrollLeft = Math.max(0, Math.min(row.scrollWidth - row.clientWidth, chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2))
  })
}

let observer: ResizeObserver | undefined
// The choices' own widths change with their counts, the language and the text size; saved views come later.
const observeChoices = () => {
  observer?.disconnect()
  for (const choice of track.value?.querySelectorAll('button') ?? []) observer?.observe(choice)
}

watch([filter, () => props.savedChosen, () => props.saved?.map(({ id, name }) => `${id}:${name}`).join('|')], async () => {
  await nextTick()
  observeChoices()
  place()
  showChosen()
})

onMounted(() => {
  place()
  showChosen()
  observer = new ResizeObserver(() => {
    slides.value = false
    place()
    showChosen()
  })
  observeChoices()
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div
    ref="track"
    class="ui-segmented relative flex gap-1 overflow-x-auto rounded-lg p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    role="group"
    :aria-label="t('office.filters.label')"
  >
    <span
      aria-hidden="true"
      class="absolute inset-y-1 left-0 hidden rounded-lg bg-thumb shadow-chosen @min-[36rem]/app:block"
      :class="slides ? '[transition:translate_200ms_ease-out,width_200ms_ease-out]' : ''"
      :style="{ width: `${pill.width}px`, translate: `${pill.left}px 0` }"
    />
    <button
      v-for="choice in inboxFilters"
      :key="choice"
      type="button"
      class="pressable relative flex min-h-11 shrink-0 items-center justify-center gap-x-1.5 rounded-lg px-3 py-1 text-[0.9375rem] font-semibold whitespace-nowrap @min-[36rem]/app:px-3"
      :class="filter === choice && !savedChosen ? on : off"
      :aria-pressed="filter === choice && !savedChosen"
      @click="choose(choice, $event)"
    >
      <span>{{ label(choice) }}</span>
      <span class="tabular rounded-lg text-center text-xs leading-5 font-semibold text-muted hc:min-w-5 hc:bg-tap hc:px-1.5 hc:text-ink">{{ filterOrders(orders, choice, today).length }}</span>
      <span v-if="choice === 'needsLook' && lateCount() > 0" class="tabular rounded-lg text-xs leading-5 font-semibold text-problem hc:bg-problem-tint hc:px-1.5">
        {{ t('office.filters.late', lateCount()) }}
      </span>
    </button>
    <button
      v-for="view in saved ?? []"
      :key="view.id"
      type="button"
      class="pressable relative flex min-h-11 max-w-[12rem] shrink-0 items-center justify-center rounded-lg px-3 py-1 text-[0.9375rem] font-semibold whitespace-nowrap"
      :class="savedChosen === view.id ? on : off"
      :aria-pressed="savedChosen === view.id"
      @click="chooseSaved(view.id, $event)"
    >
      <span class="truncate">{{ view.name }}</span>
    </button>
  </div>
</template>
