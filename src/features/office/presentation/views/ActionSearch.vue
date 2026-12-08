<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import LoadingSpinner from '@/shared/LoadingSpinner.vue'
import SearchField from '@/shared/SearchField.vue'
import { useOfficeSessionQuery } from '../../data/queries'
import { askFind } from './actionFind'
import { useJumpToOrder } from './useJumpToOrder'

/**
 * At the top of the office's Action Center: an order or invoice number. One that names a single
 * order opens it; anything else opens All, searched for what was typed. The sheet closes once the
 * screen has moved. On a touch screen the field only opens the full-screen search drawer
 * (`ActionFind`), as All's does: typing in the sheet would have the keyboard lift it off the bottom.
 */
const emit = defineEmits<{ done: [] }>()
const { t } = useI18n()
const typed = ref('')
const session = useOfficeSessionQuery()
const { jump, busy, failed } = useJumpToOrder(() => session.data.value?.today)
/** Read once: a device does not change its kind of screen while the sheet is open. */
const touch = Boolean(globalThis.matchMedia?.('(pointer: coarse)').matches)

function openFind() {
  emit('done')
  askFind()
}

async function go() {
  if (busy.value) return
  if (await jump(typed.value)) {
    typed.value = ''
    emit('done')
  }
}
</script>

<template>
  <div v-if="touch" class="px-1 pb-4" data-vaul-no-drag>
    <SearchField model-value="" opens :label="t('office.actionSearch.label')" :placeholder="t('office.actionSearch.placeholder')" @open="openFind" />
  </div>
  <form v-else class="px-1 pb-4" role="search" novalidate data-vaul-no-drag @submit.prevent="go">
    <label class="relative block">
      <span class="sr-only">{{ t('office.actionSearch.label') }}</span>
      <AppIcon name="search" :size="18" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        v-model="typed"
        type="search"
        class="h-12 w-full ui-field pr-12 pl-10 text-base"
        :placeholder="t('office.actionSearch.placeholder')"
        autocomplete="off"
        autocapitalize="characters"
        enterkeyhint="search"
        maxlength="80"
        :aria-busy="busy || undefined"
        @input="failed = false"
      />
      <button
        type="submit"
        class="pressable absolute top-1/2 right-0.5 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-brand-text active:bg-tap disabled:opacity-60"
        :aria-label="t('office.actionSearch.go')"
        :disabled="!typed.trim() || busy"
      >
        <LoadingSpinner v-if="busy" :size="18" />
        <AppIcon v-else name="chevron-right" :size="20" />
      </button>
    </label>
    <p v-if="failed" class="mt-1 text-sm font-semibold text-problem" role="alert">{{ t('office.actionSearch.failed') }}</p>
  </form>
</template>
