<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

/** "Order again" while an order is being prepared: its products are replaced only when the chef says so. */
defineProps<{ productCount: number }>()
const emit = defineEmits<{ replace: [] }>()

const { t } = useI18n()
const dialog = useTemplateRef('dialog')

function replace() {
  dialog.value?.close()
  emit('replace')
}

defineExpose({ open: () => dialog.value?.showModal() })
</script>

<template>
  <dialog
    ref="dialog"
    class="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg bg-ground p-5 text-ink shadow-float backdrop:bg-black/45"
    :aria-label="t('order.replaceTitle')"
  >
    <h2 class="text-lg font-bold">{{ t('order.replaceTitle') }}</h2>
    <p class="mt-2 text-muted">{{ t('order.replaceBody', productCount) }}</p>
    <div class="mt-5 flex flex-col gap-2">
      <button type="button" class="raised pressable h-12 rounded-lg bg-brand font-normal hc:font-semibold text-on-brand active:bg-brand-press" @click="replace">
        {{ t('order.replaceConfirm') }}
      </button>
      <button type="button" class="raised pressable h-12 rounded-lg border border-key-edge bg-key font-normal hc:font-semibold active:bg-tap" @click="dialog?.close()">
        {{ t('order.keepCurrent') }}
      </button>
    </div>
  </dialog>
</template>
