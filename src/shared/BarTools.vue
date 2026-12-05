<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import AppIcon, { type IconName } from './AppIcon.vue'
import SheetDialog from './SheetDialog.vue'
import { fitTools, toolbarSlots, type FitTool } from './toolbarFit'
import { useShownAfter } from './useShownAfter'

/** A tool of a screen, for its bar: what it is called, its icon, and where it leads or what it opens. */
export interface BarTool extends FitTool {
  key: string
  icon: IconName
  label: string
  /** Its short word under the icon in the bottom toolbar ("Print"); `label` says it in full. */
  word: string
  /** A screen of the app it leads to. */
  to?: RouteLocationRaw
  /** An address outside the app: a phone number, an email, a file in a new tab. */
  href?: string
  /** A count beside its icon, such as the filters on. */
  badge?: number
}

/**
 * A screen's tools in the middle of its bottom toolbar, between back and the bell: as many as
 * its slots hold, by priority, and the rest under More (⋯), in a sheet with their words; never More
 * for one tool. What cannot be undone is there, last, in red; in red in the bar too when alone. A tool without `to` or `href` is announced
 * with `use`, after the sheet has closed, so the sheet it opens comes up alone. While some of its
 * tools are still on their way (an order's invoice loading), `waiting` says how many more slots they
 * take: the bar holds all of its tools' places, so nothing around them moves, and shows one faint
 * block across them only after 250 ms; then every tool fades in together (owner, 2026-12-04).
 */
const props = withDefaults(defineProps<{ tools: readonly BarTool[]; slots?: number; title: string; waiting?: number }>(), { slots: toolbarSlots, waiting: 0 })
const emit = defineEmits<{ use: [key: string] }>()

const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const fit = computed(() => fitTools(props.tools, props.slots))
/** A line sets what cannot be undone apart from the rest. */
const firstFinal = computed(() => fit.value.more.findIndex((tool) => tool.final))

/** Its tools' places, held while some are on their way: those it has, and those coming. */
const held = computed(() => (props.waiting > 0 ? keys.value.length + props.waiting : 0))
const keys = computed(() => [...fit.value.shown.map((tool) => tool.key), ...(fit.value.more.length > 0 ? ['more'] : [])])
/** The block is drawn only when the wait is long enough to notice. */
const shapes = useShownAfter(() => held.value > 0, { atLeast: 0 })
/** The block spans the places held, which keep the bar's spacing. */
const places = useTemplateRef<HTMLElement[]>('places')
const block = ref<Record<string, string>>()
watch(
  [shapes, held],
  () => {
    const first = places.value?.[0]
    const last = places.value?.at(-1)
    block.value =
      shapes.value && first && last
        ? { left: `${first.offsetLeft}px`, top: `${first.offsetTop}px`, width: `${last.offsetLeft + last.offsetWidth - first.offsetLeft}px`, height: `${first.offsetHeight}px` }
        : undefined
  },
  { flush: 'post' },
)
/** Once the places are let go, the tools come in together. */
const arriving = ref(false)
watch(held, (now, before) => (arriving.value = before > 0 && now === 0))

const icon = 'pressable relative flex size-11 shrink-0 items-center justify-center rounded-full ui-bar-button'
const row = 'pressable flex min-h-13 w-full items-center gap-3 rounded-lg px-3 text-left text-base active:bg-tap'

/** A file or page opens beside the app; a phone number or email opens the phone's own app. */
const newTab = (href: string) => /^(https?|blob):/.test(href)

function choose(tool: BarTool) {
  sheet.value?.close()
  if (!tool.to && !tool.href) emit('use', tool.key)
}
</script>

<template>
  <template v-if="held > 0">
    <span v-for="slot in held" ref="places" :key="`place-${slot}`" class="flex size-11 shrink-0 items-center justify-center" data-word="&nbsp;" aria-hidden="true">
      <i />
    </span>
    <span v-if="block" class="ui-bar-arrive pointer-events-none absolute rounded-xl bg-current/10" :style="block" aria-hidden="true" />
  </template>
  <template v-for="tool in held > 0 ? [] : fit.shown" :key="tool.key">
    <RouterLink v-if="tool.to" :to="tool.to" :class="[icon, { 'ui-bar-arrive': arriving }]" :aria-label="tool.label" :data-word="tool.word">
      <AppIcon :name="tool.icon" :size="22" />
    </RouterLink>
    <a v-else-if="tool.href" :href="tool.href" :target="newTab(tool.href) ? '_blank' : undefined" rel="noopener" :class="[icon, { 'ui-bar-arrive': arriving }]" :aria-label="tool.label" :data-word="tool.word">
      <AppIcon :name="tool.icon" :size="22" />
    </a>
    <button v-else type="button" :class="[icon, { 'text-(--brand-red-on-bar)': tool.final, 'ui-bar-arrive': arriving }]" :aria-label="tool.label" :data-word="tool.word" aria-haspopup="dialog" @click="emit('use', tool.key)">
      <AppIcon :name="tool.icon" :size="22" />
      <span
        v-if="tool.badge"
        class="tabular absolute top-1 right-1 flex min-w-4.5 items-center justify-center ui-bar-badge rounded-full bg-brand px-1 text-[0.6875rem] leading-4.5 font-bold text-on-brand"
        aria-hidden="true"
      >{{ tool.badge }}</span>
    </button>
  </template>
  <button v-if="held === 0 && fit.more.length > 0" type="button" :class="[icon, { 'ui-bar-arrive': arriving }]" :aria-label="t('barWords.more')" :data-word="t('barWords.more')" aria-haspopup="dialog" @click="sheet?.open()">
    <AppIcon name="more" :size="22" />
  </button>
  <SheetDialog v-if="fit.more.length > 0" ref="sheet" :title="title">
    <ul class="px-2 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
      <li v-for="(tool, index) in fit.more" :key="tool.key" :class="index > 0 && index === firstFinal ? 'mt-1 border-t border-line pt-1' : ''">
        <RouterLink v-if="tool.to" :to="tool.to" :class="row" @click="choose(tool)">
          <AppIcon :name="tool.icon" :size="22" class="shrink-0 text-muted" />
          <span class="min-w-0 [overflow-wrap:anywhere]">{{ tool.label }}</span>
        </RouterLink>
        <a v-else-if="tool.href" :href="tool.href" :target="newTab(tool.href) ? '_blank' : undefined" rel="noopener" :class="row" @click="choose(tool)">
          <AppIcon :name="tool.icon" :size="22" class="shrink-0 text-muted" />
          <span class="min-w-0 [overflow-wrap:anywhere]">{{ tool.label }}</span>
        </a>
        <button v-else type="button" :class="[row, tool.final ? 'font-semibold text-problem active:bg-problem-tint' : '']" @click="choose(tool)">
          <AppIcon :name="tool.icon" :size="22" class="shrink-0" :class="tool.final ? '' : 'text-muted'" />
          <span class="min-w-0 [overflow-wrap:anywhere]">{{ tool.label }}</span>
        </button>
      </li>
    </ul>
  </SheetDialog>
</template>
