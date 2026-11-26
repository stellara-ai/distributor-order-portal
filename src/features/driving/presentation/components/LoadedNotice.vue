<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/** "Bananas loaded · Undo", just above the tabs for a few seconds after a tick. */
defineProps<{ name: string }>()
const emit = defineEmits<{ undo: [] }>()
const { t } = useI18n()
</script>

<template>
  <div
    class="ui-motion-enter fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] z-30 mx-auto flex max-w-2xl items-center gap-2 rounded-lg bg-ink py-1.5 pr-1.5 pl-4 text-ground shadow-float"
    role="status"
  >
    <span class="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{{ t('drive.load.loadedNotice', { name }) }}</span>
    <button
      type="button"
      class="pressable min-h-11 shrink-0 rounded-lg px-3 font-bold underline underline-offset-4 hover:bg-ground/10 active:bg-ground/15"
      @click="emit('undo')"
    >
      {{ t('drive.load.undo') }}
    </button>
  </div>
</template>
