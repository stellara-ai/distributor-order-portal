<script setup lang="ts">
import { DEFAULT_TIME, FAVORITE_NAME_MAX } from '@core/favorites'
import type { Weekday } from '@core/ordering'
import { computed, ref, useId, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import ToggleSwitch from '@/shared/ToggleSwitch.vue'
import type { SendRecord } from '../../model'
import DayChips from './DayChips.vue'
import SendRecords from './SendRecords.vue'
import { sayTime } from './scheduleWords'

export interface FavoriteShown {
  id: string
  name: string
  ready: boolean
  days: Weekday[]
  at: string
  /** Its products still listed, as they would go in the cart: the quantity and pack apart, and together as `amount`. */
  lines: { id: string; name: string; amount: string; quantity: string; unit: string; photo?: string }[]
  /** The products' total at today's prices, where every one has a price. */
  total?: string
  /** How many it holds that the business no longer lists. */
  missing: number
  /** Whether it sends on its own, and who set it; none where the business does not allow it. */
  autoSend?: { on: boolean; by?: string }
  /** Its days set to send on its own, the newest first. */
  sends: SendRecord[]
}

/**
 * One favorite: its products, its name, and the days it is ready to send. Use it puts its products in
 * the cart to check and send; nothing sends by itself. Not today sets it aside for the day.
 */
const props = defineProps<{
  favorite?: FavoriteShown
  /** When it last went out, in words: today, or earlier this week for one without days. */
  wentOut?: string
  saving: boolean
  failed: boolean
  /** Whether the business lets a favorite have days; off, its days are kept but not shown or changed. */
  schedules: boolean
  /** The times it may be set to, ending before the ordering cutoff. */
  times: string[]
  /** The ordering cutoff ("HH:MM"), or none. */
  cutoff: string | null
  /** Opened from its ticket's ⋯: only its name, days and sending; the ticket already shows its products, and Remove leaves with Undo there. */
  editing?: boolean
}>()
const emit = defineEmits<{ skip: []; remove: []; save: [values: { name: string; days: Weekday[]; at: string; autoSend?: boolean }]; autoSend: [on: boolean] }>()

const { t, locale } = useI18n()
const ids = useId()
const sheet = useTemplateRef('sheet')
const name = ref('')
const days = ref<Weekday[]>([])
const at = ref(DEFAULT_TIME)
const removing = ref(false)
/** Sending on its own as the form has it: off, and not to be turned on, while no day is chosen. */
const auto = ref(false)

watch(
  () => props.favorite?.id,
  () => {
    name.value = props.favorite?.name ?? ''
    days.value = [...(props.favorite?.days ?? [])]
    // A time kept from before the cutoff rule, or past a cutoff moved earlier, becomes the latest offered.
    const kept = props.favorite?.at ?? DEFAULT_TIME
    at.value = props.times.includes(kept) ? kept : (props.times.filter((time) => time < kept).at(-1) ?? props.times.at(-1) ?? DEFAULT_TIME)
    removing.value = false
    auto.value = props.favorite?.autoSend?.on ?? false
  },
  { immediate: true },
)
watch(
  () => props.favorite?.autoSend?.on,
  (on) => (auto.value = on ?? false),
)
watch(days, (chosen) => chosen.length === 0 && (auto.value = false))

const scheduleChanged = computed(
  () => !!props.favorite && (days.value.join() !== props.favorite.days.join() || (days.value.length > 0 && at.value !== props.favorite.at)),
)
const autoChanged = computed(() => !!props.favorite?.autoSend && auto.value !== props.favorite.autoSend.on)
const changed = computed(() => !!props.favorite && (name.value.trim() !== props.favorite.name || scheduleChanged.value || autoChanged.value))
/**
 * Flipped with the days as saved, it is saved at once, as before; with days chosen but not yet saved, it goes
 * with them on Save, so it is never turned on for a favorite the server still holds without days.
 */
function flipAuto() {
  auto.value = !auto.value
  if (!scheduleChanged.value && props.favorite && props.favorite.days.length > 0) emit('autoSend', auto.value)
}
function saveForm() {
  emit('save', { name: name.value.trim(), days: [...days.value], at: at.value, ...(autoChanged.value ? { autoSend: auto.value } : {}) })
}
const valid = computed(() => name.value.trim().length > 0 && (days.value.length === 0 || props.times.includes(at.value)))

defineExpose({ open: () => sheet.value?.open(), close: () => sheet.value?.close() })
</script>

<template>
  <SheetDialog ref="sheet" :title="favorite?.name ?? t('favorites.heading')">
    <div v-if="favorite" class="flex flex-col gap-4 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:px-5 sm:pb-5">
      <p v-if="favorite.ready && schedules && !editing" class="font-semibold text-brand-text">{{ t('favorites.ready') }}</p>
      <!-- No order from here (owner, 2026-12-12): a favorite is ordered from its card or the list beside, into the order;
           here, when it last went out, said, and for one due today, Not today. -->
      <p v-if="wentOut && !editing" class="flex items-center gap-2 text-sm text-muted">
        <AppIcon name="clock" :size="16" class="shrink-0" />
        <span>{{ wentOut }}</span>
      </p>
      <button v-if="favorite.ready && !editing" type="button" data-vaul-no-drag class="raised pressable min-h-12 rounded-lg border border-key-edge bg-key px-4 font-semibold active:bg-tap" @click="emit('skip')">
        {{ t('favorites.notToday') }}
      </button>

      <section class="flex flex-col gap-3">
        <label class="flex flex-col gap-1">
          <span class="font-semibold">{{ t('favorites.name') }}</span>
          <input v-model="name" data-vaul-no-drag class="min-h-12 ui-field px-3 text-base" :maxlength="FAVORITE_NAME_MAX" autocomplete="off" />
        </label>
        <div v-if="schedules" class="flex flex-col gap-1">
          <span :id="`${ids}-days`" class="font-semibold">{{ t('favorites.days') }}</span>
          <DayChips v-model="days" :label="t('favorites.days')" />
          <p class="text-sm text-muted">{{ t('favorites.daysHint') }}</p>
        </div>
        <label v-if="schedules && days.length > 0" class="flex flex-col gap-1">
          <span class="font-semibold">{{ t('favorites.time') }}</span>
          <select v-model="at" data-vaul-no-drag class="h-12 max-w-48 ui-field px-3 text-base">
            <option v-for="time in times" :key="time" :value="time">{{ sayTime(time, locale) }}</option>
          </select>
          <span v-if="cutoff" class="text-sm text-muted">{{ t('favorites.timeBeforeCutoff', { time: sayTime(cutoff, locale) }) }}</span>
        </label>
        <!-- From the start (owner, 2026-12-12), off and not to be turned on until a day is chosen. -->
        <div v-if="favorite.autoSend" class="-mx-1 rounded-lg border border-line">
          <ToggleSwitch
            data-vaul-no-drag
            :label="t('favorites.auto.label')"
            :hint="days.length === 0 ? t('favorites.auto.needsDay') : auto && favorite.autoSend.by ? `${t('favorites.auto.hint')} ${t('favorites.auto.setBy', { name: favorite.autoSend.by })}` : t('favorites.auto.hint')"
            :on="auto"
            :disabled="saving || days.length === 0"
            @flip="flipAuto"
          />
        </div>
        <AsyncButton
          v-if="changed"
          data-vaul-no-drag
          class="raised pressable min-h-12 rounded-lg border border-brand-edge bg-chosen px-4 font-semibold text-brand-text active:bg-brand-tint disabled:opacity-60"
          :busy="saving"
          :disabled="!valid"
          :label="t('favorites.save')"
          :busy-label="t('common.saving')"
          @click="saveForm"
        />
        <p v-if="failed" class="text-sm font-semibold text-problem" role="alert">{{ t('favorites.failed') }}</p>
      </section>

      <SendRecords v-if="favorite.autoSend?.on || favorite.sends.length > 0" class="border-t border-line pt-4" :sends="favorite.sends" :heading-id="`${ids}-sends`" />
      <section v-if="!editing" class="border-t border-line pt-4" :aria-labelledby="`${ids}-products`">
        <h3 :id="`${ids}-products`" class="quiet-label font-semibold">{{ t('favorites.products', favorite.lines.length) }}</h3>
        <ul class="mt-1 divide-y divide-line">
          <li v-for="line in favorite.lines" :key="line.id" class="flex items-baseline gap-3 py-1.5">
            <span class="tabular max-w-[45%] shrink-0 text-right font-semibold">{{ line.amount }}</span>
            <span class="min-w-0 [overflow-wrap:anywhere]">{{ line.name }}</span>
          </li>
        </ul>
        <p v-if="favorite.missing > 0" class="mt-1 text-sm text-muted">{{ t('favorites.missing', favorite.missing) }}</p>
      </section>
      <div class="border-t border-line pt-3">
        <button v-if="!removing" type="button" data-vaul-no-drag class="pressable min-h-11 rounded-lg px-2 font-semibold text-problem active:bg-tap" @click="editing ? emit('remove') : (removing = true)">
          {{ t('favorites.remove') }}
        </button>
        <div v-else class="flex flex-col gap-2">
          <p>{{ favorite.days.length > 0 ? t('favorites.unstarBody') : t('favorites.unstarTitle') }}</p>
          <button type="button" data-vaul-no-drag class="raised pressable min-h-12 rounded-lg bg-problem px-4 font-semibold text-on-brand" @click="emit('remove')">{{ t('favorites.remove') }}</button>
          <button type="button" data-vaul-no-drag class="raised pressable min-h-12 rounded-lg border border-key-edge bg-key px-4 font-semibold active:bg-tap" @click="removing = false">{{ t('favorites.keep') }}</button>
        </div>
      </div>
    </div>
  </SheetDialog>
</template>
