<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import UseDefault from './UseDefault.vue'

/** One of the business's images: how it looks now (on a dark ground when it is for dark screens), a button to choose a file, and once one is set, Use default. */
defineProps<{ id: string; url?: string; accept: string; busy: boolean; square?: boolean; dark?: boolean; caption?: string }>()
const emit = defineEmits<{ pick: [file: File]; clear: [] }>()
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
    <figure class="shrink-0">
      <div
        class="flex items-center justify-center overflow-hidden rounded-lg border p-1.5"
        :class="[square ? 'size-16' : 'h-16 w-32', dark ? 'border-sample-dark-line bg-sample-dark text-sample-dark-text' : 'border-line bg-well text-muted']"
      >
        <img v-if="url" :src="url" alt="" class="max-h-full max-w-full object-contain" />
        <AppIcon v-else name="plus" />
      </div>
      <figcaption v-if="caption" class="mt-1 text-sm text-muted">{{ caption }}</figcaption>
    </figure>
    <input :id="id" ref="input" type="file" :accept="accept" class="sr-only" @change="picked" />
    <div class="flex flex-wrap items-center gap-1">
      <AsyncButton
        class="raised pressable min-h-11 rounded-lg border border-key-edge bg-key px-4 font-semibold active:bg-tap disabled:opacity-60"
        :busy="busy"
        :label="url ? t('businessSettings.brand.replace') : t('businessSettings.brand.upload')"
        :busy-label="t('businessSettings.brand.uploading')"
        @click="input?.click()"
      />
      <UseDefault v-if="url" :busy="busy" @clear="emit('clear')" />
    </div>
  </div>
</template>
