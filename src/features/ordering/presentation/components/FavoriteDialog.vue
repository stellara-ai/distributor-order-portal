<script setup lang="ts">
import { FAVORITE_NAME_MAX } from '@core/favorites'
import type { Weekday } from '@core/ordering'
import { nextTick, ref, useId, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import DialogColumns from '@/shared/DialogColumns.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import type { FavoriteShown } from './FavoriteSheet.vue'
import FavoriteLines from './FavoriteLines.vue'
import FavoriteSchedule from './FavoriteSchedule.vue'
import SendTimeline from './SendTimeline.vue'
import { useFavoriteForm } from './favoriteForm'

/**
 * A saved order on a desk, from its card's ⋯: its name as the heading (the pencil renames it), when it
 * last went out, its schedule beside its products and what it sent on its own, and Remove apart from
 * Done. Saving stays as the phone's sheet has it: sending on its own flips at once, the rest waits for
 * Save changes, with Cancel to put it back.
 */
const props = defineProps<{
  favorite?: FavoriteShown
  lastSent?: string
  saving: boolean
  failed: boolean
  schedules: boolean
  times: string[]
  cutoff: string | null
}>()
const emit = defineEmits<{ skip: []; remove: []; save: [values: { name: string; days: Weekday[]; at: string; autoSend?: boolean }]; autoSend: [on: boolean] }>()

const { t } = useI18n()
const ids = useId()
const sheet = useTemplateRef('sheet')
const field = useTemplateRef('field')
const { name, days, at, auto, removing, changed, valid, reset, flipAuto, save } = useFavoriteForm(props, emit)

/** The name as typed while renaming; Enter or leaving keeps it, Escape drops it. Saved with Save changes. */
const renaming = ref(false)
const typed = ref('')
async function rename() {
  typed.value = name.value
  renaming.value = true
  await nextTick()
  field.value?.select()
}
function keepName() {
  if (!renaming.value) return
  if (typed.value.trim() !== '') name.value = typed.value.trim()
  renaming.value = false
}
function dropName() {
  renaming.value = false
}
function cancel(close: () => void) {
  reset()
  close()
}

defineExpose({
  open: () => {
    reset()
    renaming.value = false
    sheet.value?.open()
  },
  close: () => sheet.value?.close(),
})
</script>

<template>
  <SheetDialog ref="sheet" width="wide" :title="favorite?.name ?? t('favorites.heading')">
    <template #header="{ close }">
      <div class="flex items-start gap-4 px-8 pt-7 pb-5">
        <div class="min-w-0 flex-1">
          <p class="text-[0.8125rem] text-muted">{{ t('favorites.dialog.eyebrow') }}</p>
          <div class="mt-0.5 flex min-h-11 items-center gap-2">
            <input
              v-if="renaming"
              ref="field"
              v-model="typed"
              class="h-11 w-full max-w-[28rem] ui-field px-3 text-[1.375rem] font-semibold"
              :maxlength="FAVORITE_NAME_MAX"
              :aria-label="t('favorites.dialog.nameLabel')"
              autocomplete="off"
              @keydown.enter.prevent="keepName"
              @keydown.esc.prevent.stop="dropName"
              @blur="keepName"
            />
            <template v-else>
              <p class="min-w-0 text-[1.5rem] leading-tight font-semibold [overflow-wrap:anywhere]">{{ name }}</p>
              <button
                type="button"
                class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-well hover:text-ink active:bg-tap"
                :aria-label="t('favorites.dialog.rename', { name })"
                :title="t('favorites.dialog.rename', { name })"
                @click="rename"
              >
                <AppIcon name="pen-line" :size="18" />
              </button>
            </template>
          </div>
          <p v-if="lastSent" class="mt-1 flex items-center gap-2 text-sm text-muted">
            <AppIcon name="clock" :size="16" class="shrink-0" />
            <span>{{ lastSent }}</span>
          </p>
        </div>
        <button type="button" autofocus class="pressable -mt-1 -mr-3 flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-well active:bg-tap" :aria-label="t('order.close')" @click="close">
          <AppIcon name="close" />
        </button>
      </div>
      <div class="mx-8 border-t border-line" />
    </template>

    <div v-if="favorite" class="px-8 pt-6 pb-7">
      <div v-if="favorite.ready && schedules" class="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-brand-tint px-4 py-2">
        <span class="text-sm font-medium text-brand-text">{{ t('favorites.ready') }}</span>
        <button type="button" class="pressable min-h-11 rounded-lg px-3 text-sm font-medium text-brand-text active:bg-tap" @click="emit('skip')">{{ t('favorites.notToday') }}</button>
      </div>
      <DialogColumns v-if="schedules">
        <template #start>
          <FavoriteSchedule v-model:days="days" v-model:at="at" :auto="auto" :auto-send="favorite.autoSend" :saving="saving" :times="times" :cutoff="cutoff" @flip="flipAuto" />
        </template>
        <template #end>
          <FavoriteLines :lines="favorite.lines" :missing="favorite.missing" :heading-id="`${ids}-products`" />
          <SendTimeline v-if="favorite.autoSend?.on || favorite.sends.length > 0" :sends="favorite.sends" :heading-id="`${ids}-sends`" />
        </template>
      </DialogColumns>
      <FavoriteLines v-else :lines="favorite.lines" :missing="favorite.missing" :heading-id="`${ids}-products`" />
      <p v-if="failed" class="mt-4 text-sm font-medium text-problem" role="alert">{{ t('favorites.failed') }}</p>
    </div>

    <template #footer="{ close }">
      <div v-if="favorite" class="flex min-h-[4.75rem] flex-wrap items-center justify-between gap-3 px-8 py-4">
        <div v-if="removing" class="flex flex-wrap items-center gap-3" role="group" :aria-label="t('favorites.dialog.removeTitle')">
          <p class="text-sm">
            <span class="font-medium">{{ t('favorites.dialog.removeTitle') }}</span>
            <span v-if="favorite.days.length > 0" class="ml-1 text-muted">{{ t('favorites.unstarBody') }}</span>
          </p>
          <button type="button" class="pressable h-11 rounded-lg bg-problem px-4 text-sm font-medium text-on-brand" @click="emit('remove')">{{ t('favorites.remove') }}</button>
          <button type="button" class="pressable h-11 rounded-lg border border-line-strong px-4 text-sm font-medium active:bg-tap" @click="removing = false">{{ t('favorites.keep') }}</button>
        </div>
        <button v-else type="button" class="pressable -ml-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-[0.9375rem] font-medium text-problem hover:bg-problem-tint active:bg-tap" @click="removing = true">
          <AppIcon name="trash" :size="18" />
          {{ t('favorites.dialog.remove') }}
        </button>
        <div v-if="!removing" class="flex items-center gap-3">
          <template v-if="changed">
            <button type="button" class="pressable h-11 rounded-lg border border-line-strong px-5 text-[0.9375rem] font-medium active:bg-tap" @click="cancel(close)">{{ t('favorites.dialog.cancel') }}</button>
            <AsyncButton
              class="raised pressable h-11 rounded-lg bg-brand px-6 text-[0.9375rem] font-medium text-on-brand disabled:opacity-60"
              :busy="saving"
              :disabled="!valid"
              :label="t('favorites.dialog.save')"
              :busy-label="t('common.saving')"
              @click="save"
            />
          </template>
          <button v-else type="button" class="raised pressable h-11 rounded-lg bg-brand px-7 text-[0.9375rem] font-medium text-on-brand" @click="close">{{ t('favorites.dialog.done') }}</button>
        </div>
      </div>
    </template>
  </SheetDialog>
</template>
