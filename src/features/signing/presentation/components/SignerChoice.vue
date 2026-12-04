<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { looksLikeEmail } from '@core/orderInput'

/**
 * Who is signing. On the client's own device, the person signed in, or someone else allowed to
 * sign there; nobody else can be named. On the business's, handed over, nobody is chosen:
 * someone allowed, or a name typed now, never both. Choosing someone listed clears and closes
 * "Someone else"; tapping them again opens it.
 */
const props = defineProps<{ self: string | undefined; signers: readonly { id: string; name: string }[]; contactId: string | undefined; name: string; email: string }>()
const emit = defineEmits<{ contact: [id: string | undefined]; name: [name: string]; email: [email: string] }>()

/** A name not on the list: its email, so they are told each time it is signed in their name. */
const emailWrong = computed(() => !looksLikeEmail(props.email))
const isNew = computed(() => !props.self && props.contactId === undefined && props.name.trim().length >= 2 && !props.signers.some((signer) => signer.name.trim().toLowerCase() === props.name.trim().toLowerCase()))

function choose(id: string) {
  if (props.self) return emit('contact', id)
  const next = props.contactId === id ? undefined : id
  emit('contact', next)
  if (next) emit('name', '')
}

const { t } = useI18n()
const choice = 'pressable min-h-12 rounded-lg border px-4 [overflow-wrap:anywhere]'
const chosen = 'border-brand bg-brand text-on-brand'
const notChosen = 'border-key-edge bg-key active:bg-tap'
</script>

<template>
  <div>
    <div v-if="self || signers.length > 0" class="flex flex-wrap gap-2">
      <button v-if="self" type="button" :class="[choice, contactId === undefined ? chosen : notChosen]" :aria-pressed="contactId === undefined" @click="emit('contact', undefined)">{{ self }}</button>
      <button
        v-for="signer in signers"
        :key="signer.id"
        type="button"
        :class="[choice, contactId === signer.id ? chosen : notChosen]"
        :aria-pressed="contactId === signer.id"
        @click="choose(signer.id)"
      >
        {{ signer.name }}
      </button>
    </div>
    <label v-if="!self" class="block" :class="{ 'mt-3': signers.length > 0, 'text-muted': contactId !== undefined }">
      <span class="quiet-label">{{ signers.length > 0 ? t('signing.someoneElse') : t('signing.fullName') }}</span>
      <input
        type="text"
        maxlength="80"
        autocomplete="off"
        autocapitalize="words"
        class="mt-1 h-12 w-full rounded-lg border border-edge px-3 text-base disabled:border-line disabled:bg-well disabled:text-muted"
        :disabled="contactId !== undefined"
        :value="name"
        @input="emit('name', ($event.target as HTMLInputElement).value)"
      />
    </label>
    <label v-if="isNew" class="mt-3 block">
      <span class="quiet-label">{{ t('signing.newEmail') }}</span>
      <span class="block text-sm text-muted">{{ t('signing.newEmailHint') }}</span>
      <input
        type="email"
        inputmode="email"
        maxlength="254"
        autocomplete="off"
        autocapitalize="off"
        class="mt-1 h-12 w-full rounded-lg border border-edge px-3 text-base"
        :value="email"
        :aria-invalid="emailWrong"
        @input="emit('email', ($event.target as HTMLInputElement).value)"
      />
      <span v-if="emailWrong" class="mt-1 block text-sm font-semibold text-problem" role="alert">{{ t('signing.badEmail') }}</span>
    </label>
  </div>
</template>
