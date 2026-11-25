<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/**
 * Who is signing. On the client's own device, the person signed in, or someone else allowed to
 * sign there; nobody else can be named. On the business's, handed over, nobody is chosen:
 * someone allowed, or a name typed now.
 */
defineProps<{ self: string | undefined; signers: readonly { id: string; name: string }[]; contactId: string | undefined; name: string }>()
const emit = defineEmits<{ contact: [id: string | undefined]; name: [name: string] }>()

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
        @click="emit('contact', !self && contactId === signer.id ? undefined : signer.id)"
      >
        {{ signer.name }}
      </button>
    </div>
    <label v-if="!self" class="block" :class="{ 'mt-3': signers.length > 0 }">
      <span class="quiet-label">{{ signers.length > 0 ? t('signing.someoneElse') : t('signing.fullName') }}</span>
      <input
        type="text"
        maxlength="80"
        autocomplete="off"
        autocapitalize="words"
        class="mt-1 h-12 w-full rounded-lg border border-edge px-3 text-base"
        :value="name"
        @input="emit('name', ($event.target as HTMLInputElement).value)"
      />
    </label>
  </div>
</template>
