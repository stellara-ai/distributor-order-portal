<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

/** Emptying the order being prepared, like a cart: only when the chef says so. */
defineProps<{ itemCount: number }>()
const emit = defineEmits<{ clear: [] }>()

const { t } = useI18n()
const dialog = useTemplateRef('dialog')

function clear() {
  dialog.value?.close()
  emit('clear')
}

defineExpose({ open: () => dialog.value?.showModal() })
</script>

<template>
  <dialog
    ref="dialog"
    class="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg bg-ground p-5 text-ink shadow-float backdrop:bg-black/45"
    :aria-label="t('order.clear.title')"
  >
    <h2 class="text-lg font-bold">{{ t('order.clear.title') }}</h2>
    <p class="mt-2 text-muted">{{ t('order.clear.body', itemCount) }}</p>
    <div class="mt-5 flex flex-col gap-2">
      <button type="button" class="raised pressable h-12 rounded-lg border border-problem font-semibold text-problem active:bg-problem-tint" @click="clear">
        {{ t('order.clear.action') }}
      </button>
      <button type="button" class="raised pressable h-12 rounded-lg border border-key-edge bg-key font-normal hc:font-semibold active:bg-tap" @click="dialog?.close()">
        {{ t('order.keepCurrent') }}
      </button>
    </div>
  </dialog>
</template>
