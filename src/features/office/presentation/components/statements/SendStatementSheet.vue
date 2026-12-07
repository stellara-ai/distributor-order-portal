<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import * as z from 'zod'

import ConfirmSheet from '@/shared/ConfirmSheet.vue'

/**
 * Before a statement's email goes (payments-spec.md, section 8): the first send names who gets it, the
 * client's billing contacts who receive statements, with the business's copies; sending again picks
 * among the client's billing contacts or takes another address. Each address gets it once, whatever is
 * pressed again.
 */
const props = defineProps<{ about: string; again: boolean; /** Billing contacts who receive statements. */ contacts: string[]; /** Every billing contact, for sending again. */ everyone: string[]; /** The business keeps copies of what it sends. */ withCopies: boolean; busy: boolean; error?: string }>()
const emit = defineEmits<{ send: [to?: string[]] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')

const picked = ref<string[]>([])
const typed = ref('')
const missing = ref<string>()

function open() {
  picked.value = [...props.contacts]
  typed.value = ''
  missing.value = undefined
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

const flip = (address: string) => (picked.value = picked.value.includes(address) ? picked.value.filter((each) => each !== address) : [...picked.value, address])

function confirm() {
  if (!props.again) {
    emit('send')
    return
  }
  const other = typed.value.trim()
  if (other && !z.email().safeParse(other).success) {
    missing.value = t('office.clientMoney.badEmail')
    return
  }
  const to = [...new Set([...picked.value, ...(other ? [other] : [])].map((each) => each.toLowerCase()))]
  if (to.length === 0) {
    missing.value = t('office.statement.pickSomeone')
    return
  }
  emit('send', to)
}
const body = computed(() => (props.again ? t('office.statement.againBody') : props.withCopies ? t('office.statement.sendBodyCopies', { to: props.contacts.join(', ') }) : t('office.statement.sendBody', { to: props.contacts.join(', ') })))
</script>

<template>
  <ConfirmSheet
    ref="sheet"
    :about="about"
    :title="again ? t('office.statement.againTitle') : t('office.statement.sendTitle')"
    :body="body"
    :action-label="again ? t('office.statement.sendAgain') : t('office.statement.send')"
    :safe-label="t('office.statement.notNow')"
    :destructive="false"
    :busy="busy"
    :busy-label="t('office.statement.sending')"
    :error="missing ?? error"
    :closes-on-confirm="false"
    @confirm="confirm"
  >
    <template v-if="again">
      <div v-if="everyone.length > 0" class="mt-3 flex flex-wrap gap-2" role="group" :aria-label="t('office.clientMoney.contacts')" data-vaul-no-drag>
        <button
          v-for="address in everyone"
          :key="address"
          type="button"
          class="pressable min-h-11 max-w-full rounded-lg px-3 font-semibold [overflow-wrap:anywhere]"
          :class="picked.includes(address) ? 'bg-brand text-on-brand' : 'raised border border-key-edge bg-key active:bg-tap'"
          :aria-pressed="picked.includes(address)"
          @click="flip(address); missing = undefined"
        >
          {{ address }}
        </button>
      </div>
      <label class="mt-3 block">
        <span class="text-sm font-semibold">{{ t('office.statement.otherAddress') }}</span>
        <input
          v-model="typed"
          type="email"
          inputmode="email"
          class="mt-1 h-12 w-full ui-field px-3 text-base"
          maxlength="254"
          autocomplete="off"
          data-vaul-no-drag
          @input="missing = undefined"
        />
      </label>
    </template>
  </ConfirmSheet>
</template>
