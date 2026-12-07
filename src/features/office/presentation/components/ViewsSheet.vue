<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { addToBar, BAR_SIZE, builtInViews, isBuiltInView, removeFromBar, swapOnBar } from '@core/viewBar'
import AppIcon, { type IconName } from '@/shared/AppIcon.vue'
import ReorderList from '@/shared/ReorderList.vue'
import SearchField from '@/shared/SearchField.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import type { SavedView } from '../../model/savedViews'
import { builtInLabel } from './inbox'
import { vListKeys } from '@/shared/listKeys'

/**
 * Every view the person can open: the built-in ones and the saved ones, their own and those shared,
 * each by its whole name. What is on their bar comes first, in its order. A view tapped opens.
 * Edit turns the list into the bar's editor: drag or move what is on the bar, take a view off, or
 * add one; with the bar full, adding asks which to swap out. Each change is kept at once.
 */
const props = defineProps<{ bar: readonly string[]; views: readonly SavedView[]; chosen?: string; error?: string }>()
const emit = defineEmits<{ open: [key: string]; setBar: [keys: string[]]; edit: [id: string] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')

const query = ref('')
const editing = ref(false)
/** A view waiting for a place on a full bar. */
const swapping = ref<string>()

function open() {
  query.value = ''
  editing.value = false
  swapping.value = undefined
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

interface Entry {
  key: string
  name: string
  detail?: string
  mine: boolean
  icon: IconName
}

/** Each view's mark, so the list scans by shape: the built-in ones their own, a saved one a filter, one shared with you people. */
const BUILT_IN_ICON: Record<(typeof builtInViews)[number], IconName> = { ready: 'inbox', needsLook: 'alert', confirmed: 'receipt', unpaid: 'cash' }

function entryOf(key: string): Entry | undefined {
  if (isBuiltInView(key)) return { key, name: builtInLabel(key, t), mine: false, icon: BUILT_IN_ICON[key] }
  const view = props.views.find((item) => item.id === key)
  if (!view) return undefined
  const detail = view.mine ? (view.shared ? t('views.sharedByYou') : undefined) : view.maker ? t('views.madeBy', { name: view.maker }) : undefined
  return { key, name: view.name, mine: view.mine, icon: view.mine ? 'filter' : 'people', ...(detail ? { detail } : {}) }
}
const present = (entry: Entry | undefined): entry is Entry => entry !== undefined

const onBar = computed(() => props.bar.map(entryOf).filter(present))
const offBar = computed(() => [...builtInViews, ...props.views.map((view) => view.id)].filter((key) => !props.bar.includes(key)).map(entryOf).filter(present))
const offMine = computed(() => offBar.value.filter((entry) => isBuiltInView(entry.key) || entry.mine))
const offShared = computed(() => offBar.value.filter((entry) => !isBuiltInView(entry.key) && !entry.mine))

const fold = (words: string) => words.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase()
const typed = computed(() => query.value.trim())
const found = computed(() => [...onBar.value, ...offBar.value].filter((entry) => fold(entry.name).includes(fold(typed.value))))

const groups = computed(() =>
  typed.value
    ? [{ key: 'found', title: undefined, entries: found.value }]
    : [
        { key: 'bar', title: t('views.onBar'), entries: onBar.value },
        { key: 'more', title: t('views.more'), entries: offMine.value },
        { key: 'shared', title: t('views.sharedByOffice'), entries: offShared.value },
      ].filter((group) => group.entries.length > 0),
)

function choose(key: string) {
  emit('open', key)
  sheet.value?.close()
}

function add(key: string) {
  const next = addToBar(props.bar, key)
  if (next) emit('setBar', next)
  else swapping.value = key
}
function swapFor(out: string) {
  if (swapping.value) emit('setBar', swapOnBar(props.bar, out, swapping.value))
  swapping.value = undefined
}
const swappingName = computed(() => (swapping.value ? (entryOf(swapping.value)?.name ?? '') : ''))

const say = {
  drag: (name: string) => t('views.drag', { name }),
  moveUp: (name: string) => t('views.moveUp', { name }),
  moveDown: (name: string) => t('views.moveDown', { name }),
  remove: (name: string) => t('views.removeFromBar', { name }),
}
const barItems = computed(() => onBar.value.map((entry) => ({ id: entry.key, name: entry.name, detail: entry.detail ?? '' })))

const row = 'pressable flex min-h-13 w-full items-center gap-3 rounded-xl px-3 py-2 text-left active:bg-tap'
const key = 'raised pressable flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-lg border border-key-edge bg-key px-3 font-semibold active:bg-tap'
const link = 'pressable flex min-h-11 shrink-0 items-center rounded-lg px-2 font-semibold text-brand-text active:bg-tap'
</script>

<template>
  <SheetDialog ref="sheet" :title="t('views.menu')" search>
    <template #pinned>
      <div class="flex items-center gap-2 px-4 pt-1 pb-3">
        <SearchField v-if="!editing" v-model="query" class="min-w-0 flex-1" :label="t('views.find')" :placeholder="t('views.find')" />
        <p v-else class="min-w-0 flex-1 font-semibold" aria-live="polite">{{ t('views.onBarCount', { n: onBar.length, max: BAR_SIZE }) }}</p>
        <button type="button" data-vaul-no-drag :class="link" :aria-pressed="editing" @click="(editing = !editing), (swapping = undefined), (query = '')">
          {{ editing ? t('views.done') : t('views.edit') }}
        </button>
      </div>
    </template>

    <p v-if="error" class="mx-4 mt-3 text-sm font-semibold text-problem" role="alert">{{ error }}</p>

    <!-- The bar's editor: what is on it in its order, then what may be added. -->
    <div v-if="editing" class="px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]" data-vaul-no-drag>
      <div v-if="swapping" class="mb-3 rounded-lg bg-well p-3" role="group" :aria-label="t('views.barFull', { name: swappingName })">
        <p class="font-semibold [overflow-wrap:anywhere]">{{ t('views.barFull', { name: swappingName }) }}</p>
        <div class="mt-2 flex flex-wrap gap-2">
          <button v-for="entry in onBar" :key="entry.key" type="button" :class="key" class="max-w-full [overflow-wrap:anywhere]" @click="swapFor(entry.key)">{{ entry.name }}</button>
          <button type="button" class="pressable min-h-11 rounded-lg px-3 font-semibold text-brand-text active:bg-tap" @click="swapping = undefined">{{ t('views.cancel') }}</button>
        </div>
      </div>
      <ReorderList v-if="barItems.length > 0" :items="barItems" :say="say" unnumbered @reorder="emit('setBar', $event)" @remove="emit('setBar', removeFromBar(bar, $event))" />
      <p v-else class="text-muted">{{ t('views.barEmpty') }}</p>

      <h3 class="quiet-label mt-6 mb-2">{{ t('views.more') }}</h3>
      <ul v-if="offBar.length > 0" v-list-keys class="divide-y divide-line rounded-lg border border-line">
        <li v-for="entry in offBar" :key="entry.key" class="flex items-center gap-2 py-1 pr-1 pl-3">
          <span class="min-w-0 flex-1 py-1">
            <span class="block font-semibold [overflow-wrap:anywhere]">{{ entry.name }}</span>
            <span v-if="entry.detail" class="block text-sm text-muted [overflow-wrap:anywhere]">{{ entry.detail }}</span>
          </span>
          <button type="button" class="pressable flex size-12 shrink-0 items-center justify-center rounded-lg text-brand-text active:bg-tap" :aria-label="t('views.addToBar', { name: entry.name })" @click="add(entry.key)">
            <AppIcon name="plus" :size="22" />
          </button>
        </li>
      </ul>
      <p v-else class="text-muted">{{ t('views.nothingMore') }}</p>
    </div>

    <!-- Every view, to open one. -->
    <p v-else-if="typed && found.length === 0" class="px-4 py-8 text-center text-muted [overflow-wrap:anywhere]" role="status">{{ t('order.noMatches', { query: typed }) }}</p>
    <div v-else class="px-2 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
      <section v-for="(group, index) in groups" :key="group.key" :class="index > 0 ? 'mt-2 border-t border-line pt-2' : 'pt-1'">
        <h3 v-if="group.title" class="quiet-label px-3 pt-2 pb-1">{{ group.title }}</h3>
        <ul v-list-keys class="space-y-0.5">
          <li v-for="entry in group.entries" :key="entry.key" class="flex items-center rounded-xl" :class="entry.key === chosen ? 'ui-chosen-card' : undefined">
            <button type="button" :class="row" class="min-w-0 flex-1" :aria-current="entry.key === chosen ? 'true' : undefined" @click="choose(entry.key)">
              <AppIcon :name="entry.icon" :size="20" class="shrink-0" :class="entry.key === chosen ? 'text-brand-text' : 'text-muted'" />
              <span class="min-w-0 flex-1">
                <span class="block font-semibold [overflow-wrap:anywhere]">{{ entry.name }}</span>
                <span v-if="entry.detail" class="block text-sm text-muted [overflow-wrap:anywhere]">{{ entry.detail }}</span>
              </span>
              <AppIcon v-if="entry.key === chosen" name="check" :size="20" class="shrink-0 text-brand-text" />
            </button>
            <button
              v-if="entry.mine"
              type="button"
              class="pressable mr-1 flex size-11 shrink-0 items-center justify-center rounded-lg text-muted active:bg-tap"
              :aria-label="t('views.editNamed', { name: entry.name })"
              @click="emit('edit', entry.key)"
            >
              <AppIcon name="edit" :size="20" />
            </button>
          </li>
        </ul>
      </section>
    </div>
  </SheetDialog>
</template>
