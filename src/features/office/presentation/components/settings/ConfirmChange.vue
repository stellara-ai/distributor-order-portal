<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import SheetDialog from '@/shared/SheetDialog.vue'

/**
 * "Save this change?" for a setting about money or numbering: what it was and what it becomes, in
 * words. Keep as it is comes first, the safe answer.
 */
defineProps<{ rows: { label: string; from: string; to: string }[] }>()
const emit = defineEmits<{ save: []; keep: [] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')

defineExpose({ open: () => sheet.value?.open(), close: () => sheet.value?.close() })
</script>

<template>
  <SheetDialog width="compact" ref="sheet" :title="t('businessSettings.confirm.title')" @close="emit('keep')">
    <div class="space-y-3 p-4">
      <dl class="divide-y divide-line rounded-lg border border-line bg-chosen">
        <div v-for="row in rows" :key="row.label" class="px-4 py-3">
          <dt class="text-sm text-muted">{{ row.label }}</dt>
          <dd class="mt-0.5 flex flex-wrap items-baseline gap-x-2 [overflow-wrap:anywhere]">
            <s class="text-muted">{{ row.from }}</s>
            <AppIcon name="chevron-right" :size="16" class="self-center text-muted" />
            <span class="font-semibold">{{ row.to }}</span>
          </dd>
        </div>
      </dl>
      <div class="grid grid-cols-2 gap-3 pb-[env(safe-area-inset-bottom,0px)]">
        <button type="button" class="raised pressable min-h-12 rounded-lg border border-key-edge bg-key font-semibold active:bg-tap" @click="sheet?.close()">
          {{ t('businessSettings.confirm.keep') }}
        </button>
        <button type="button" class="raised pressable min-h-12 rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press" @click="emit('save')">
          {{ t('businessSettings.confirm.save') }}
        </button>
      </div>
    </div>
  </SheetDialog>
</template>
