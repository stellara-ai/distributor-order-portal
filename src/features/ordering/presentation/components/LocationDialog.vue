<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import type { Location } from '../../model'

defineProps<{ locations: Location[]; currentId: string | undefined }>()
const emit = defineEmits<{ choose: [locationId: string] }>()

const { t } = useI18n()
const sheet = useTemplateRef('sheet')

function open() {
  sheet.value?.open()
}

function choose(id: string) {
  emit('choose', id)
  sheet.value?.close()
}

defineExpose({ open })
</script>

<template>
  <SheetDialog ref="sheet" :title="t('order.location.choose')">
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
  </SheetDialog>
</template>
