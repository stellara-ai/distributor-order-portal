<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import AppIcon, { type IconName } from './AppIcon.vue'
import { hubOrder, type HubTool } from './barHub'
import LoadingSpinner from './LoadingSpinner.vue'
import SheetDialog from './SheetDialog.vue'
import { useDesk } from './useDesk'
import { useShownAfter } from './useShownAfter'

/** A tool of a screen, for its bar: what it is called, its icon, and where it leads or what it opens. */
export interface BarTool extends HubTool {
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
  /** Not usable for this one (greyed, in its place), or, the lead only, on its way (a spinner). */
  state?: 'off' | 'busy'
  /** Why it is greyed, said when it is tapped. */
  why?: string
}

/**
 * A screen's tools in its bottom toolbar, between back and the bell, in one shape on every screen
 * (owner, 2026-12-04): the screen's lead tool, always in its place (greyed while it cannot be used,
 * a spinner while it is on its way), then the Actions button in the middle, which opens every other
 * tool in a sheet: circles with their words, always the same ones in the same places, greyed
 * (saying why when tapped) where they do not apply; what cannot be undone last and in red. Nothing
 * moves from one order to the next. On a desk the top bar has room: every tool stands in it. A tool without
 * `to` or `href` is announced with `use`, after the sheet has closed, so the sheet it opens comes
 * up alone.
 */
const props = defineProps<{ lead?: BarTool; tools: readonly BarTool[]; title: string; /** Under the sheet's title: what it acts on ("Coral Gables Hospital · To invoice"). */ detail?: string }>()
const emit = defineEmits<{ use: [key: string] }>()

const { t } = useI18n()
const desk = useDesk()
const sheet = useTemplateRef('sheet')
const hub = computed(() => hubOrder(props.tools))
/** On a desk: every tool, the lead first, what cannot be undone last. */
const inline = computed(() => [...(props.lead ? [props.lead] : []), ...hub.value.open, ...hub.value.final])
/** A count on a tool in the sheet shows on the Actions button. */
const hubBadge = computed(() => props.tools.reduce((sum, tool) => sum + (tool.badge ?? 0), 0))
/** Why the greyed tool last tapped does not apply. */
const told = ref('')
function openSheet() {
  told.value = ''
  sheet.value?.open()
}
/** A spinner only once the wait is long enough to notice. */
const spinning = useShownAfter(() => props.lead?.state === 'busy', { atLeast: 0 })

const icon = 'pressable relative flex size-11 shrink-0 items-center justify-center rounded-full ui-bar-button'
const badge = 'tabular absolute top-1 right-1 flex min-w-4.5 items-center justify-center ui-bar-badge rounded-full bg-brand px-1 text-[0.6875rem] leading-4.5 font-bold text-on-brand'
/*
 * A tool that can be used stands up off the sheet: a raised card-colored circle, its icon and word in
 * ink, and it gives under the finger. One that does not apply here lies flat and quiet: a sunken
 * circle, its icon and word faint, still sharp (owner, 2026-12-05: not faded, which dimmed the whole sheet).
 */
const tile = 'flex w-full min-w-0 flex-col items-center gap-2 rounded-xl px-1 py-2 text-center text-sm'
const usable = 'pressable font-semibold text-ink'
const resting = 'font-medium text-faint'
const disc = 'relative flex size-15 items-center justify-center rounded-full'
/** On black a shadow does not show: a dark appearance lifts the circle by a lighter fill instead. */
const raised = 'bg-chosen shadow-raised dark:bg-key hc:border-2 hc:border-ink'
const flat = 'bg-well hc:border hc:border-edge'
const row = 'flex min-h-13 w-full items-center gap-3 px-4 text-left text-base font-semibold'

/** A file or page opens beside the app; a phone number or email opens the phone's own app. */
const newTab = (href: string) => /^(https?|blob):/.test(href)

function choose(tool: BarTool) {
  if (tool.state) {
    told.value = tool.why ?? ''
    return
  }
  sheet.value?.close()
  if (!tool.to && !tool.href) emit('use', tool.key)
}
</script>

<template>
  <template v-if="desk">
    <template v-for="tool in inline" :key="tool.key">
      <RouterLink v-if="tool.to && !tool.state" :to="tool.to" :class="icon" :aria-label="tool.label" :title="tool.label">
        <AppIcon :name="tool.icon" :size="22" />
      </RouterLink>
      <a v-else-if="tool.href && !tool.state" :href="tool.href" :target="newTab(tool.href) ? '_blank' : undefined" rel="noopener" :class="icon" :aria-label="tool.label" :title="tool.label">
        <AppIcon :name="tool.icon" :size="22" />
      </a>
      <button
        v-else
        type="button"
        :class="[icon, tool.final ? 'text-(--brand-red-on-bar)' : '', tool.state ? 'opacity-40' : '']"
        :aria-label="tool.label"
        :title="tool.label"
        :aria-disabled="Boolean(tool.state)"
        :aria-busy="tool.state === 'busy'"
        @click="!tool.state && emit('use', tool.key)"
      >
        <AppIcon :name="tool.icon" :size="22" />
        <span v-if="tool.badge" :class="badge" aria-hidden="true">{{ tool.badge }}</span>
      </button>
    </template>
  </template>

  <template v-else>
    <!-- The lead: always in its place, so the bar keeps its shape. -->
    <template v-if="lead">
      <RouterLink v-if="lead.to && !lead.state" :to="lead.to" :class="icon" :aria-label="lead.label" :data-word="lead.word">
        <AppIcon :name="lead.icon" :size="22" />
      </RouterLink>
      <a v-else-if="lead.href && !lead.state" :href="lead.href" :target="newTab(lead.href) ? '_blank' : undefined" rel="noopener" :class="icon" :aria-label="lead.label" :data-word="lead.word">
        <AppIcon :name="lead.icon" :size="22" />
      </a>
      <button
        v-else
        type="button"
        :class="[icon, lead.state === 'off' ? 'opacity-40' : '']"
        :aria-label="lead.label"
        :data-word="lead.word"
        :aria-disabled="Boolean(lead.state)"
        :aria-busy="lead.state === 'busy'"
        @click="!lead.state && emit('use', lead.key)"
      >
        <span v-if="spinning" class="flex size-[1.375rem] items-center justify-center"><LoadingSpinner :size="20" /></span>
        <AppIcon v-else :name="lead.icon" :size="22" />
        <span v-if="lead.badge" :class="badge" aria-hidden="true">{{ lead.badge }}</span>
      </button>
    </template>

    <!-- Actions: in the middle, an icon like the others, every other tool behind it. -->
    <button
      type="button"
      :class="[icon, tools.length === 0 ? 'opacity-40' : '']"
      :aria-label="t('barWords.actions')"
      :data-word="t('barWords.actions')"
      :aria-disabled="tools.length === 0"
      aria-haspopup="dialog"
      @click="tools.length > 0 && openSheet()"
    >
      <AppIcon name="grid" :size="22" />
      <span v-if="hubBadge" :class="badge" aria-hidden="true">{{ hubBadge }}</span>
    </button>

    <SheetDialog ref="sheet" :title="title">
      <template #header="{ close }">
        <div class="flex items-start justify-between gap-3 px-4 pb-3">
          <div class="min-w-0">
            <p class="text-lg font-bold" aria-hidden="true">{{ title }}</p>
            <p v-if="detail" class="truncate text-sm text-muted">{{ detail }}</p>
          </div>
          <button type="button" data-vaul-no-drag class="pressable -mt-1 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-well" :aria-label="t('order.close')" @click="close">
            <AppIcon name="close" />
          </button>
        </div>
      </template>
      <div class="px-3 pt-4 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
        <ul v-if="hub.open.length > 0" class="grid grid-cols-4 gap-x-1 gap-y-3">
          <li v-for="tool in hub.open" :key="tool.key">
            <RouterLink v-if="tool.to && !tool.state" :to="tool.to" :class="[tile, usable]" :aria-label="tool.label" @click="choose(tool)">
              <span :class="[disc, raised]"><AppIcon :name="tool.icon" :size="26" /></span>
              <span class="max-w-full [overflow-wrap:anywhere]">{{ tool.word }}</span>
            </RouterLink>
            <a v-else-if="tool.href && !tool.state" :href="tool.href" :target="newTab(tool.href) ? '_blank' : undefined" rel="noopener" :class="[tile, usable]" :aria-label="tool.label" @click="choose(tool)">
              <span :class="[disc, raised]"><AppIcon :name="tool.icon" :size="26" /></span>
              <span class="max-w-full [overflow-wrap:anywhere]">{{ tool.word }}</span>
            </a>
            <button v-else type="button" :class="[tile, tool.state ? resting : usable]" :aria-label="tool.label" :aria-disabled="Boolean(tool.state)" @click="choose(tool)">
              <span :class="[disc, tool.state ? flat : raised]">
                <AppIcon :name="tool.icon" :size="26" />
                <span v-if="tool.badge" class="tabular absolute -top-1 -right-1 flex min-w-5 items-center justify-center rounded-full bg-brand px-1 text-xs leading-5 font-bold text-on-brand" aria-hidden="true">{{ tool.badge }}</span>
              </span>
              <span class="max-w-full [overflow-wrap:anywhere]">{{ tool.word }}</span>
            </button>
          </li>
        </ul>
        <p class="min-h-6 px-1 pt-2 pb-1 text-center text-sm text-muted" role="status">{{ told }}</p>
        <!-- What cannot be undone: apart, in a card of its own, as a phone sets a destructive action apart. -->
        <ul v-if="hub.final.length > 0" class="divide-y divide-line overflow-hidden rounded-xl bg-chosen shadow-raised hc:border-2 hc:border-ink">
          <li v-for="tool in hub.final" :key="tool.key">
            <button
              type="button"
              :class="[row, tool.state ? 'text-faint' : 'pressable text-problem active:bg-problem-tint']"
              :aria-disabled="Boolean(tool.state)"
              @click="choose(tool)"
            >
              <AppIcon :name="tool.icon" :size="22" class="shrink-0" />
              <span class="min-w-0 [overflow-wrap:anywhere]">{{ tool.label }}</span>
            </button>
          </li>
        </ul>
      </div>
    </SheetDialog>
  </template>
</template>
