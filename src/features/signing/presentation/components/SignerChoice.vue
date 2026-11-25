<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/** Who is signing: someone who signed here before, or a name typed now. */
defineProps<{ signers: readonly { id: string; name: string }[]; contactId: string | undefined; name: string }>()
const emit = defineEmits<{ contact: [id: string | undefined]; name: [name: string] }>()

const { t } = useI18n()
</script>

<template>
  <div>
    <div v-if="signers.length > 0" class="flex flex-wrap gap-2">
      <button
        v-for="signer in signers"
        :key="signer.id"
        type="button"
        class="pressable min-h-12 rounded-lg border px-4 [overflow-wrap:anywhere]"
        :class="contactId === signer.id ? 'border-brand bg-brand text-on-brand' : 'border-key-edge bg-key active:bg-tap'"
        :aria-pressed="contactId === signer.id"
        @click="emit('contact', contactId === signer.id ? undefined : signer.id)"
      >
        {{ signer.name }}
      </button>
    </div>
    <label class="block" :class="{ 'mt-3': signers.length > 0 }">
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
