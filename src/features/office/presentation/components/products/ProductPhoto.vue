<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import LoadingSpinner from '@/shared/LoadingSpinner.vue'

/**
 * A product's photo in its sheet: the photo (or an empty tile), a button to upload one (on a phone
 * it offers the camera too) or change it, and one to take it off. While a photo is saving, both
 * wait and say so.
 */
defineProps<{ url?: string; busy: boolean; error?: string }>()
const emit = defineEmits<{ pick: [file: File]; remove: [] }>()
const { t } = useI18n()
const picker = useTemplateRef('picker')

function chosen(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) emit('pick', file)
}
const button = 'raised pressable min-h-11 rounded-lg border border-key-edge bg-key px-3 font-semibold active:bg-tap disabled:opacity-60'
</script>

<template>
  <div>
    <p class="mb-1 font-semibold">{{ t('businessSettings.products.photo') }}</p>
    <div class="flex items-center gap-3">
      <span class="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-well ring-1 ring-line">
        <img v-if="url" :src="url" alt="" width="80" height="80" class="size-full object-cover" :class="{ 'opacity-40': busy }" />
        <LoadingSpinner v-if="busy" class="absolute" />
      </span>
      <div class="flex min-w-0 flex-wrap gap-2">
        <input ref="picker" type="file" accept="image/*" class="sr-only" tabindex="-1" aria-hidden="true" @change="chosen" />
        <button type="button" :class="button" :disabled="busy" :aria-busy="busy" @click="picker?.click()">
          {{ busy ? t('common.saving') : url ? t('businessSettings.products.changePhoto') : t('businessSettings.products.uploadPhoto') }}
        </button>
        <button v-if="url" type="button" class="pressable min-h-11 rounded-lg px-3 font-semibold text-problem active:bg-problem-tint disabled:opacity-60" :disabled="busy" @click="emit('remove')">
          {{ t('businessSettings.products.removePhoto') }}
        </button>
      </div>
    </div>
    <p v-if="error" class="mt-1 text-sm font-semibold text-problem" role="alert">{{ error }}</p>
  </div>
</template>
