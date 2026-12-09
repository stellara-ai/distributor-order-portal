<script setup lang="ts">
import { DEFAULT_TIME, FAVORITE_NAME_MAX } from '@core/favorites'
import type { Weekday } from '@core/ordering'
import { computed, ref, useId, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import DayChips from './DayChips.vue'

export interface FavoriteShown {
  id: string
  name: string
  ready: boolean
  days: Weekday[]
  at: string
  /** Its products still listed, as they would go in the cart. */
  lines: { id: string; name: string; amount: string }[]
  /** How many it holds that the business no longer lists. */
  missing: number
}

/**
 * One favorite: its products, its name, and the days it is ready to send. Use it puts its products in
 * the cart to check and send; nothing sends by itself. Not today sets it aside for the day.
 */
const props = defineProps<{
  favorite?: FavoriteShown
  saving: boolean
  failed: boolean
  locked: boolean
  /** Whether the business lets a favorite have days; off, its days are kept but not shown or changed. */
  schedules: boolean
}>()
const emit = defineEmits<{ use: []; skip: []; remove: []; save: [values: { name: string; days: Weekday[]; at: string }] }>()

const { t } = useI18n()
const ids = useId()
const sheet = useTemplateRef('sheet')
const name = ref('')
const days = ref<Weekday[]>([])
const at = ref(DEFAULT_TIME)
const removing = ref(false)

watch(
  () => props.favorite?.id,
  () => {
    name.value = props.favorite?.name ?? ''
    days.value = [...(props.favorite?.days ?? [])]
    at.value = props.favorite?.at ?? DEFAULT_TIME
    removing.value = false
  },
  { immediate: true },
)

const changed = computed(
  () => !!props.favorite && (name.value.trim() !== props.favorite.name || days.value.join() !== props.favorite.days.join() || (days.value.length > 0 && at.value !== props.favorite.at)),
)
const valid = computed(() => name.value.trim().length > 0 && /^\d\d:\d\d$/.test(at.value))

defineExpose({ open: () => sheet.value?.open(), close: () => sheet.value?.close() })
</script>

<template>
  <SheetDialog ref="sheet" :title="favorite?.name ?? t('favorites.heading')">
    <div v-if="favorite" class="flex flex-col gap-4 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:px-5 sm:pb-5">
      <p v-if="favorite.ready && schedules" class="font-semibold text-brand-text">{{ t('favorites.ready') }}</p>
      <div class="flex flex-col gap-2">
        <AsyncButton
          data-vaul-no-drag
          class="raised pressable min-h-12 rounded-lg bg-brand px-4 font-semibold text-on-brand active:bg-brand-press disabled:opacity-60"
          :busy="false"
          :disabled="locked || favorite.lines.length === 0"
          :label="favorite.ready ? t('favorites.checkAndSend') : t('favorites.use')"
          @click="emit('use')"
        />
        <button v-if="favorite.ready" type="button" data-vaul-no-drag class="raised pressable min-h-12 rounded-lg border border-key-edge bg-key px-4 font-semibold active:bg-tap" @click="emit('skip')">
          {{ t('favorites.notToday') }}
        </button>
      </div>

      <section :aria-labelledby="`${ids}-products`">
        <h3 :id="`${ids}-products`" class="quiet-label font-semibold">{{ t('favorites.products', favorite.lines.length) }}</h3>
        <ul class="mt-1 divide-y divide-line">
          <li v-for="line in favorite.lines" :key="line.id" class="flex items-baseline gap-3 py-1.5">
            <span class="tabular max-w-[45%] shrink-0 text-right font-semibold">{{ line.amount }}</span>
            <span class="min-w-0 [overflow-wrap:anywhere]">{{ line.name }}</span>
          </li>
        </ul>
        <p v-if="favorite.missing > 0" class="mt-1 text-sm text-muted">{{ t('favorites.missing', favorite.missing) }}</p>
      </section>

      <section class="flex flex-col gap-3 border-t border-line pt-4">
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
          <input v-model="at" type="time" step="1800" data-vaul-no-drag class="min-h-12 max-w-40 ui-field px-3 text-base" />
        </label>
        <AsyncButton
          v-if="changed"
          data-vaul-no-drag
          class="raised pressable min-h-12 rounded-lg border border-brand-edge bg-chosen px-4 font-semibold text-brand-text active:bg-brand-tint disabled:opacity-60"
          :busy="saving"
          :disabled="!valid"
          :label="t('favorites.save')"
          :busy-label="t('common.saving')"
          @click="emit('save', { name: name.trim(), days, at })"
        />
        <p v-if="failed" class="text-sm font-semibold text-problem" role="alert">{{ t('favorites.failed') }}</p>
      </section>

      <div class="border-t border-line pt-3">
        <button v-if="!removing" type="button" data-vaul-no-drag class="pressable min-h-11 rounded-lg px-2 font-semibold text-problem active:bg-tap" @click="removing = true">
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
