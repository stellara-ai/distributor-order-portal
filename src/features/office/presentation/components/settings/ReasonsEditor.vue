<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { REASON_MAX, REASONS_MAX } from '@core/signing'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * A list of reasons to sign by, each said once: one added or taken off at a time, saved as it
 * changes. The business's, a client's and a location's lists are all this.
 */
const props = defineProps<{ reasons: readonly string[]; label: string; disabled?: boolean }>()
const emit = defineEmits<{ save: [reasons: string[]] }>()
const { t } = useI18n()

const draft = ref('')
const said = computed(() => draft.value.trim())
const twice = computed(() => props.reasons.some((reason) => reason.toLowerCase() === said.value.toLowerCase()))
const full = computed(() => props.reasons.length >= REASONS_MAX)

function add() {
  if (!said.value || twice.value || full.value || props.disabled) return
  emit('save', [...props.reasons, said.value])
  draft.value = ''
}
</script>

<template>
  <div>
    <ul v-if="reasons.length > 0" class="divide-y divide-line overflow-hidden rounded-lg border border-line">
      <li v-for="reason in reasons" :key="reason" class="flex min-h-12 items-center gap-2 pl-4">
        <span class="min-w-0 flex-1 py-2 [overflow-wrap:anywhere]">{{ reason }}</span>
        <button
          type="button"
          class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg text-muted active:bg-tap disabled:opacity-60"
          :aria-label="t('signingSettings.removeReason', { reason })"
          :disabled="disabled"
          @click="emit('save', reasons.filter((kept) => kept !== reason))"
        >
          <AppIcon name="close" :size="18" />
        </button>
      </li>
    </ul>
    <p v-else class="text-sm text-muted">{{ t('signingSettings.noReasons') }}</p>
    <form v-if="!full" class="mt-2 flex gap-2" @submit.prevent="add">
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
    </form>
    <p v-if="said && twice" class="mt-1.5 text-sm font-semibold text-waiting" role="status">{{ t('signingSettings.reasonTwice') }}</p>
    <p v-if="full" class="mt-1.5 text-sm text-muted">{{ t('signingSettings.reasonsFull', { n: REASONS_MAX }) }}</p>
  </div>
</template>
