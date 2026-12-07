<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { type Reason, REASON_MAX, REASONS_MAX } from '@core/signing'

import AppIcon from '@/shared/AppIcon.vue'
import SettingChoice from './SettingChoice.vue'

/**
 * A business's list of reasons, each named once: one added or taken off at a time, saved as it
 * changes. Signing's reasons are each All good or Needs a look (owner, 2026-12-06), and a new one is
 * neither until the person picks, so none is added without being thought about. Signing's lists (the
 * business's, a client's, a location's) and the reasons to cancel and to void are all this.
 */
const props = defineProps<{
  reasons: readonly Reason[]
  label: string
  disabled?: boolean
  /** Each says whether it needs a look: signing's reasons. */
  kinds?: boolean
  /** Said when the list is empty. */
  empty: string
}>()
const emit = defineEmits<{ save: [reasons: Reason[]] }>()
const { t } = useI18n()

type Kind = 'fine' | 'look'
const kindOptions = computed<{ value: Kind; label: string }[]>(() => [
  { value: 'fine', label: t('signingSettings.allGood') },
  { value: 'look', label: t('signingSettings.needsLook') },
])
const kindOf = (reason: Reason): Kind => (reason.needsLook ? 'look' : 'fine')

const draft = ref('')
const kind = ref<Kind>()
/** Add was pressed before the new reason was said to be one or the other. */
const asked = ref(false)
const said = computed(() => draft.value.trim())
const twice = computed(() => props.reasons.some(({ name }) => name.toLowerCase() === said.value.toLowerCase()))
const full = computed(() => props.reasons.length >= REASONS_MAX)

function add() {
  if (!said.value || twice.value || full.value || props.disabled) return
  if (props.kinds && !kind.value) {
    asked.value = true
    return
  }
  emit('save', [...props.reasons, { name: said.value, needsLook: kind.value === 'look' }])
  draft.value = ''
  kind.value = undefined
  asked.value = false
}

function choose(picked: Kind) {
  kind.value = picked
  asked.value = false
}

const changed = (reason: Reason, picked: Kind) => props.reasons.map((kept) => (kept.name === reason.name ? { ...kept, needsLook: picked === 'look' } : kept))
</script>

<template>
  <div>
    <ul v-if="reasons.length > 0" class="divide-y divide-line overflow-hidden rounded-lg border border-line">
      <li v-for="reason in reasons" :key="reason.name" class="pt-1 pr-1 pl-4" :class="kinds ? 'pb-3' : 'pb-1'">
        <div class="flex min-h-11 items-center gap-2">
          <span class="min-w-0 flex-1 py-2 [overflow-wrap:anywhere]">{{ reason.name }}</span>
          <button
            type="button"
            class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg text-muted active:bg-tap disabled:opacity-60"
            :aria-label="t('signingSettings.removeReason', { reason: reason.name })"
            :disabled="disabled"
            @click="emit('save', reasons.filter((kept) => kept.name !== reason.name))"
          >
            <AppIcon name="close" :size="18" />
          </button>
        </div>
        <div v-if="kinds" class="mr-3" :class="{ 'pointer-events-none opacity-60': disabled }">
          <SettingChoice :label="t('signingSettings.kindOf', { reason: reason.name })" :options="kindOptions" :value="kindOf(reason)" @choose="emit('save', changed(reason, $event))" />
        </div>
      </li>
    </ul>
    <p v-else class="text-sm text-muted">{{ empty }}</p>
    <form v-if="!full" class="mt-2 space-y-2" @submit.prevent="add">
      <div class="flex gap-2">
        <input
          v-model="draft"
          type="text"
          :maxlength="REASON_MAX"
          autocapitalize="sentences"
          enterkeyhint="done"
          :aria-label="label"
          :placeholder="t('signingSettings.reasonPlaceholder')"
          class="h-12 min-w-0 flex-1 ui-field px-3 text-base"
          :disabled="disabled"
        />
        <button
          type="submit"
          class="raised pressable flex min-h-12 shrink-0 items-center gap-1.5 rounded-lg border border-key-edge bg-key px-4 font-semibold active:bg-tap disabled:opacity-60"
          :disabled="disabled || !said || twice"
        >
          <AppIcon name="plus" :size="18" />{{ t('signingSettings.addReason') }}
        </button>
      </div>
      <div v-if="kinds" :class="{ 'pointer-events-none opacity-60': disabled }">
        <SettingChoice :label="t('signingSettings.newKind')" :options="kindOptions" :value="kind" @choose="choose" />
      </div>
    </form>
    <p v-if="said && twice" class="mt-1.5 text-sm font-semibold text-waiting" role="status">{{ t('signingSettings.reasonTwice') }}</p>
    <p v-else-if="asked" class="mt-1.5 text-sm font-semibold text-waiting" role="status">{{ t('signingSettings.chooseKind') }}</p>
    <p v-if="full" class="mt-1.5 text-sm text-muted">{{ t('signingSettings.reasonsFull', { n: REASONS_MAX }) }}</p>
  </div>
</template>
