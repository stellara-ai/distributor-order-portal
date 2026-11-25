<script setup lang="ts">
/** Who is signing on the client's own device: the person signed in, or someone else allowed to sign there. Nobody else can be named. */
defineProps<{ self: string; signers: readonly { id: string; name: string }[]; contactId: string | undefined }>()
const emit = defineEmits<{ contact: [id: string | undefined] }>()

const choice = 'pressable min-h-12 rounded-lg border px-4 [overflow-wrap:anywhere]'
const chosen = 'border-brand bg-brand text-on-brand'
const notChosen = 'border-key-edge bg-key active:bg-tap'
</script>

<template>
  <div class="flex flex-wrap gap-2">
    <button type="button" :class="[choice, contactId === undefined ? chosen : notChosen]" :aria-pressed="contactId === undefined" @click="emit('contact', undefined)">{{ self }}</button>
    <button v-for="signer in signers" :key="signer.id" type="button" :class="[choice, contactId === signer.id ? chosen : notChosen]" :aria-pressed="contactId === signer.id" @click="emit('contact', signer.id)">
      {{ signer.name }}
    </button>
  </div>
</template>
