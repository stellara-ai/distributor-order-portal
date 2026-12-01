<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { type CheckedAddress, linesOf, sameLines } from '@core/address'
import AppIcon from '@/shared/AppIcon.vue'
import type { AddressFinder } from '../../../model/addressFinder'
import AddressCompare, { type Choice } from './AddressCompare.vue'
import AddressSearch from './AddressSearch.vue'

/**
 * Every address the office enters: typed line by line, then checked against Google when saved
 * (`confirm`), the office picking Google's form or its own; or found by a place's name. Emits the
 * lines (what invoices and drivers read) and the checked parts, or null for one kept as typed.
 * `settled` once typing leaves the field, for a screen that saves each setting on its own.
 */
const props = defineProps<{ label: string; lines: string[]; place: CheckedAddress | null; finder: AddressFinder; maxLines?: number; hideLabel?: boolean }>()
const emit = defineEmits<{ change: [lines: string[], place: CheckedAddress | null]; settled: [] }>()
const { t } = useI18n()
const search = useTemplateRef('search')
const compare = useTemplateRef('compare')
const fieldset = useTemplateRef('fieldset')
const inputs = useTemplateRef('inputs')

const field = 'mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base'
const count = computed(() => props.maxLines ?? 3)
const shown = computed(() => Array.from({ length: count.value }, (_, index) => props.lines[index] ?? ''))
const checked = computed(() => props.place !== null && sameLines(props.lines.filter(Boolean), linesOf(props.place)))
const problem = ref<string>()
const dirty = ref(false)
const finding = ref(false)

function type(index: number, text: string) {
  const lines = [...shown.value]
  lines[index] = text
  dirty.value = true
  emit('change', lines, null)
}

function found(address: CheckedAddress) {
  finding.value = false
  problem.value = undefined
  search.value?.close()
  emit('change', linesOf(address).slice(0, count.value), address)
  emit('settled')
}

async function typeInstead(reason?: string) {
  finding.value = false
  problem.value = reason
  search.value?.close()
  await nextTick()
  inputs.value?.[0]?.focus()
}

function find() {
  finding.value = true
  search.value?.open()
}

// Leaving the field after typing, not for its own search or check.
function left(event: FocusEvent) {
  if (!dirty.value || finding.value || fieldset.value?.contains(event.relatedTarget as Node | null)) return
  dirty.value = false
  emit('settled')
}

/**
 * The address to save: as checked, or after the office picks Google's form or its own. Null when
 * the office goes back to edit it. When Google cannot be asked, it is kept as typed.
 */
async function confirm(): Promise<Choice> {
  dirty.value = false
  const typed = props.lines.map((line) => line.trim()).filter(Boolean)
  if (typed.length === 0) return { lines: [], place: null }
  if (checked.value && props.place) return { lines: typed, place: props.place }
  let answer
  try {
    answer = await props.finder.check(typed)
  } catch (failure) {
    console.warn('Checking the address failed; kept as typed', failure)
    return { lines: typed, place: null }
  }
  if (answer.status !== 'ok') return { lines: typed, place: null }
  const { suggested, next } = answer.result
  const sure = suggested !== null && next === 'accept' && sameLines(typed, linesOf(suggested))
  const choice = sure ? { lines: linesOf(suggested), place: suggested } : await compare.value!.ask(typed, suggested)
  if (!choice) {
    await nextTick()
    inputs.value?.[0]?.focus()
    return null
  }
  const lines = choice.lines.slice(0, count.value)
  emit('change', lines, choice.place)
  return { lines, place: choice.place }
}
defineExpose({ confirm })
</script>

<template>
  <fieldset ref="fieldset" class="space-y-1" @focusout="left">
    <legend :class="hideLabel ? 'sr-only' : 'font-semibold'">{{ label }}</legend>
    <input
      v-for="(line, index) in shown"
      :key="index"
      ref="inputs"
      :value="line"
      :class="field"
      maxlength="120"
      autocomplete="off"
      :aria-label="t('businessSettings.clients.line', { n: index + 1 })"
      @input="type(index, ($event.target as HTMLInputElement).value)"
    />
    <p v-if="problem" class="text-sm font-semibold text-problem" role="status">{{ problem }}</p>
    <div class="flex items-center justify-between gap-3">
      <span v-if="checked" class="flex items-center gap-1 text-sm text-ok"><AppIcon name="check" :size="16" />{{ t('address.checked') }}</span>
      <span v-else />
      <button type="button" class="pressable -mr-2 flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-brand-text active:bg-well" @click="find">
        <AppIcon name="search" :size="16" />{{ t('address.findByName') }}
      </button>
    </div>
    <AddressSearch ref="search" :title="label" :finder="finder" @pick="found" @by-hand="typeInstead" @closed="finding = false" />
    <AddressCompare ref="compare" />
  </fieldset>
</template>
