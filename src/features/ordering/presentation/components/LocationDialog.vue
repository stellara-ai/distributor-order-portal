<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import type { Location } from '../../model'

defineProps<{ locations: Location[]; currentId: string | undefined }>()
const emit = defineEmits<{ choose: [locationId: string] }>()

const { t } = useI18n()
const dialog = ref<HTMLDialogElement>()

function open() {
  dialog.value?.showModal()
}

function choose(id: string) {
  emit('choose', id)
  dialog.value?.close()
}

defineExpose({ open })
</script>

<template>
  <dialog
    ref="dialog"
    class="m-0 mt-auto max-h-[85dvh] w-full max-w-none rounded-t-2xl bg-ground p-0 text-ink shadow-float backdrop:bg-black/45 sm:m-auto sm:max-w-md sm:rounded-2xl"
    :aria-label="t('order.location.choose')"
    @click.self="dialog?.close()"
  >
    <div class="flex items-center justify-between border-b border-line px-4 py-2">
      <h2 class="text-lg font-bold">{{ t('order.location.choose') }}</h2>
      <button
        type="button"
        class="pressable -mr-2 flex size-11 items-center justify-center rounded-lg active:bg-well"
        :aria-label="t('order.close')"
        @click="dialog?.close()"
      >
        <AppIcon name="close" />
      </button>
    </div>
    <ul class="overflow-y-auto overscroll-contain pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]">
      <li v-for="location in locations" :key="location.id" class="border-b border-line last:border-0">
        <button
          type="button"
          class="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left hover:bg-well active:bg-well"
          :aria-current="location.id === currentId"
          @click="choose(location.id)"
        >
          <span class="min-w-0 flex-1">
            <span class="block font-semibold [overflow-wrap:anywhere]">{{ location.name }}</span>
            <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ location.clientName }}</span>
          </span>
          <AppIcon v-if="location.id === currentId" name="check" class="text-brand-text" />
        </button>
      </li>
    </ul>
  </dialog>
</template>
