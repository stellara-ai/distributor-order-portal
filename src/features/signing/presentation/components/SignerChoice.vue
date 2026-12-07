<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { looksLikeEmail } from '@core/orderInput'

/**
 * Who is signing, picked from the phone's own list (owner, 2026-12-06). On the client's own
 * device: the person signed in, or someone else allowed to sign there; nobody else. On the
 * business's, handed over: someone allowed to sign at the location, or, last, "Someone not
 * listed", whose name is typed with their email if they give one. A typed name never becomes an
 * authorized signer: only the office adds one, and the location's people are told.
 */
const props = defineProps<{ self: string | undefined; signers: readonly { id: string; name: string }[]; contactId: string | undefined; typing: boolean; name: string; email: string }>()
const emit = defineEmits<{ contact: [id: string | undefined]; typing: [typing: boolean]; name: [name: string]; email: [email: string] }>()
const { t } = useI18n()

const OTHER = 'other'
const SELF = 'self'
/** Nobody to pick on the business's device: the name is typed. */
const onlyTyped = computed(() => !props.self && props.signers.length === 0)
const picked = computed(() => props.contactId ?? (props.self ? SELF : props.typing ? OTHER : ''))
const emailWrong = computed(() => !looksLikeEmail(props.email))

function pick(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  emit('contact', value === OTHER || value === SELF || value === '' ? undefined : value)
  emit('typing', value === OTHER)
  if (value !== OTHER) emit('name', '')
}
</script>

<template>
  <div>
    <select v-if="!onlyTyped" :value="picked" :aria-label="t('signing.who')" class="block h-12 w-full ui-field px-3 text-base" @change="pick">
      <option v-if="self" :value="SELF">{{ self }}</option>
      <option v-else value="" disabled>{{ t('signing.choose') }}</option>
      <option v-for="signer in signers" :key="signer.id" :value="signer.id">{{ signer.name }}</option>
      <option v-if="!self" :value="OTHER">{{ t('signing.notListed') }}</option>
    </select>
    <template v-if="!self && (typing || onlyTyped)">
      <label class="block" :class="{ 'mt-3': !onlyTyped }">
        <span class="quiet-label">{{ t('signing.fullName') }}</span>
        <input
          type="text"
          maxlength="80"
          autocomplete="off"
          autocapitalize="words"
          class="mt-1 h-12 w-full ui-field px-3 text-base"
          :value="name"
          @input="emit('name', ($event.target as HTMLInputElement).value)"
        />
      </label>
      <p class="mt-1.5 text-sm text-waiting">{{ t('signing.notAuthorized') }}</p>
      <label class="mt-3 block">
        <span class="quiet-label">{{ t('signing.newEmail') }}</span>
        <span class="block text-sm text-muted">{{ t('signing.newEmailHint') }}</span>
        <input
          type="email"
          inputmode="email"
          maxlength="254"
          autocomplete="off"
          autocapitalize="off"
          class="mt-1 h-12 w-full ui-field px-3 text-base"
          :value="email"
          :aria-invalid="emailWrong"
          @input="emit('email', ($event.target as HTMLInputElement).value)"
        />
        <span v-if="emailWrong" class="mt-1 block text-sm font-semibold text-problem" role="alert">{{ t('signing.badEmail') }}</span>
      </label>
    </template>
  </div>
</template>
