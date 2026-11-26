<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/** One of the business's images: what it is for, how it looks now, and a button to choose a file. */
defineProps<{ id: string; url?: string; accept: string; busy: boolean; square?: boolean }>()
const emit = defineEmits<{ pick: [file: File] }>()
const { t } = useI18n()
const input = useTemplateRef<HTMLInputElement>('input')

function picked(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (file) emit('pick', file)
  ;(event.target as HTMLInputElement).value = ''
}
</script>

<template>
  <div class="flex items-center gap-4">
    <div
      class="flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-well"
      :class="square ? 'size-16' : 'h-16 w-32'"
    >
      <img v-if="url" :src="url" alt="" class="max-h-full max-w-full object-contain" />
      <AppIcon v-else name="plus" class="text-muted" />
    </div>
    <input :id="id" ref="input" type="file" :accept="accept" class="sr-only" @change="picked" />
    <button type="button" class="raised pressable min-h-11 rounded-lg border border-key-edge bg-key px-4 font-semibold active:bg-tap disabled:opacity-60" :disabled="busy" @click="input?.click()">
      {{ busy ? t('businessSettings.brand.uploading') : url ? t('businessSettings.brand.replace') : t('businessSettings.brand.upload') }}
    </button>
  </div>
</template>
