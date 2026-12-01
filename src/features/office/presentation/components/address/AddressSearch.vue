<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { AddressSuggestion, CheckedAddress } from '@core/address'
import LoadingSpinner from '@/shared/LoadingSpinner.vue'
import SearchField from '@/shared/SearchField.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import type { AddressFinder } from '../../../model/addressFinder'
import GoogleMapsCredit from './GoogleMapsCredit.vue'

/**
 * Finding an address by a place's name in the full-screen drawer: Google's suggestions as it is
 * typed, the one tapped checked. When Google cannot help (today's searches spent, no answer) or
 * nothing fits, the address is typed instead. Google's credit sits under its suggestions, as its
 * terms ask when they show without a map.
 */
const props = defineProps<{ title: string; finder: AddressFinder }>()
const emit = defineEmits<{ pick: [address: CheckedAddress]; byHand: [problem?: string]; closed: [] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const input = useTemplateRef('input')

const query = ref('')
const found = ref<AddressSuggestion[]>([])
const searching = ref(false)
const problem = ref<string>()
const typed = computed(() => query.value.trim())
let asked = 0
let wait: ReturnType<typeof setTimeout> | undefined

const unavailable = (status: 'limit' | 'unavailable') => (status === 'limit' ? t('address.limit') : t('address.unavailable'))

// Asked a moment after the last key, so a word is one request rather than one per letter.
watch(typed, (text) => {
  clearTimeout(wait)
  problem.value = undefined
  if (text.length < 3) {
    found.value = []
    searching.value = false
    return
  }
  searching.value = true
  wait = setTimeout(async () => {
    const mine = ++asked
    try {
      const answer = await props.finder.suggest(text)
      if (mine !== asked) return
      if (answer.status === 'ok') found.value = answer.result
      else emit('byHand', unavailable(answer.status))
    } catch {
      if (mine === asked) problem.value = t('address.unavailable')
    } finally {
      if (mine === asked) searching.value = false
    }
  }, 300)
})

async function choose(suggestion: AddressSuggestion) {
  problem.value = undefined
  searching.value = true
  try {
    const answer = await props.finder.pick(suggestion.id)
    if (answer.status !== 'ok') emit('byHand', unavailable(answer.status))
    else if (!answer.result) problem.value = t('address.notStreet')
    else emit('pick', answer.result)
  } catch {
    problem.value = t('address.unavailable')
  } finally {
    searching.value = false
  }
}

async function open() {
  query.value = ''
  found.value = []
  problem.value = undefined
  props.finder.restart()
  sheet.value?.open()
  await nextTick()
  // On a touch screen the field is tapped, so the keyboard does not jump up on its own.
  if (globalThis.matchMedia?.('(pointer: fine)').matches) input.value?.focus()
}
defineExpose({ open, close: () => sheet.value?.close() })
</script>

<template>
  <SheetDialog ref="sheet" :title="title" search @close="emit('closed')">
    <template #pinned>
      <div class="px-4 pt-1 pb-3">
        <SearchField ref="input" v-model="query" :label="title" :placeholder="t('address.placeholder')" />
      </div>
    </template>
    <div class="min-h-40 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]" :aria-busy="searching">
      <p v-if="problem" class="px-4 pt-3 text-sm font-semibold text-problem" role="alert">{{ problem }}</p>
      <p v-if="typed.length < 3" class="px-4 py-8 text-center text-muted">{{ t('address.typeHint') }}</p>
      <div v-else-if="searching && found.length === 0" class="flex justify-center py-8"><LoadingSpinner /></div>
      <p v-else-if="found.length === 0" class="px-4 py-8 text-center text-muted [overflow-wrap:anywhere]" role="status">{{ t('order.noMatches', { query: typed }) }}</p>
      <ul v-else class="border-t border-line">
        <li v-for="suggestion in found" :key="suggestion.id" class="border-b border-line">
          <button type="button" class="pressable flex min-h-14 w-full flex-col justify-center px-4 py-2 text-left hover:bg-well active:bg-well disabled:opacity-60" :disabled="searching" @click="choose(suggestion)">
            <span class="font-semibold [overflow-wrap:anywhere]">{{ suggestion.main }}</span>
            <span class="text-sm text-muted [overflow-wrap:anywhere]">{{ suggestion.secondary }}</span>
          </button>
        </li>
      </ul>
      <p v-if="found.length > 0" class="flex justify-end px-4 pt-2"><GoogleMapsCredit /></p>
      <button type="button" class="pressable mx-4 mt-4 min-h-12 w-[calc(100%-2rem)] rounded-lg bg-well font-semibold active:bg-line" @click="emit('byHand')">
        {{ t('address.byHand') }}
      </button>
    </div>
  </SheetDialog>
</template>
