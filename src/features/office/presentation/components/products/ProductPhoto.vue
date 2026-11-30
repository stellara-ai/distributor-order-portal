<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import LoadingSpinner from '@/shared/LoadingSpinner.vue'

/**
 * A product's photo in its sheet. Upload one (on a phone the camera is offered too), change it,
 * remove it, or generate one. A generated photo is never waited for: while it is on its way the
 * sheet says so and can be closed; when it comes, a product without a photo shows it with Undo,
 * and one that had a photo shows the new one beside Keep and Discard.
 */
defineProps<{
  url?: string
  busy: boolean
  error?: string
  canGenerate: boolean
  request?: { id: string; status: 'waiting' | 'applied' | 'ready'; url?: string }
}>()
const emit = defineEmits<{ pick: [file: File]; remove: []; generate: []; answer: [requestId: string, answer: 'keep' | 'discard' | 'undo'] }>()
const { t } = useI18n()
const picker = useTemplateRef('picker')

function chosen(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) emit('pick', file)
}
const button = 'raised pressable min-h-11 rounded-lg border border-key-edge bg-key px-3 font-semibold active:bg-tap disabled:opacity-60'
const tile = 'relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-well ring-1 ring-line'
</script>

<template>
  <div>
    <p class="mb-1 font-semibold">{{ t('businessSettings.products.photo') }}</p>

    <!-- A generated photo that waits for Keep or Discard, beside the one the product has. -->
    <div v-if="request?.status === 'ready'" class="flex items-center gap-3">
      <span :class="tile"><img v-if="url" :src="url" alt="" width="80" height="80" class="size-full object-cover" /></span>
      <span :class="[tile, 'ring-2 ring-brand']"><img v-if="request.url" :src="request.url" alt="" width="80" height="80" class="size-full object-cover" /></span>
      <div class="min-w-0">
        <p class="text-sm font-semibold">{{ t('businessSettings.products.newPhoto') }}</p>
        <div class="mt-1 flex flex-wrap gap-2">
          <button type="button" :class="button" :disabled="busy" @click="emit('answer', request.id, 'keep')">{{ t('businessSettings.products.keepPhoto') }}</button>
          <button type="button" class="pressable min-h-11 rounded-lg px-3 font-semibold text-problem active:bg-problem-tint disabled:opacity-60" :disabled="busy" @click="emit('answer', request.id, 'discard')">{{ t('businessSettings.products.discardPhoto') }}</button>
        </div>
      </div>
    </div>

    <div v-else class="flex items-center gap-3">
      <span :class="tile">
        <img v-if="url" :src="url" alt="" width="80" height="80" class="size-full object-cover" :class="{ 'opacity-40': busy || request?.status === 'waiting' }" />
        <LoadingSpinner v-if="busy || request?.status === 'waiting'" class="absolute" />
      </span>
      <p v-if="request?.status === 'waiting'" class="min-w-0 text-sm text-muted" role="status">{{ t('businessSettings.products.generating') }}</p>
      <div v-else class="flex min-w-0 flex-wrap gap-2">
        <template v-if="request?.status === 'applied'">
          <p class="w-full text-sm font-semibold">{{ t('businessSettings.products.newPhoto') }}</p>
          <button type="button" :class="button" :disabled="busy" @click="emit('answer', request.id, 'undo')">{{ t('businessSettings.products.undoPhoto') }}</button>
        </template>
        <input ref="picker" type="file" accept="image/*" class="sr-only" tabindex="-1" aria-hidden="true" @change="chosen" />
        <button type="button" :class="button" :disabled="busy" :aria-busy="busy" @click="picker?.click()">
          {{ busy ? t('common.saving') : url ? t('businessSettings.products.changePhoto') : t('businessSettings.products.uploadPhoto') }}
        </button>
        <button v-if="canGenerate" type="button" :class="button" :disabled="busy" @click="emit('generate')">{{ t('businessSettings.products.generatePhoto') }}</button>
        <button v-if="url && request?.status !== 'applied'" type="button" class="pressable min-h-11 rounded-lg px-3 font-semibold text-problem active:bg-problem-tint disabled:opacity-60" :disabled="busy" @click="emit('remove')">
          {{ t('businessSettings.products.removePhoto') }}
        </button>
      </div>
    </div>
    <p v-if="error" class="mt-1 text-sm font-semibold text-problem" role="alert">{{ error }}</p>
  </div>
</template>
