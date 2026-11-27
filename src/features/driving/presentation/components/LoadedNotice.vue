<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/** "Bananas loaded · Undo", just above the tabs for a few seconds after a tick, in the one notice place. */
/** The product last ticked; the notice shows while there is one. */
defineProps<{ name?: string }>()
const emit = defineEmits<{ undo: [] }>()
const { t } = useI18n()
</script>

<template>
  <Teleport defer to="#notice-host">
  <Transition name="ui-notice">
    <div
      v-if="name"
      class="pointer-events-auto flex items-center gap-2 rounded-lg bg-ink py-1.5 pr-1.5 pl-4 text-ground shadow-float"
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
  </Transition>
  </Teleport>
</template>
