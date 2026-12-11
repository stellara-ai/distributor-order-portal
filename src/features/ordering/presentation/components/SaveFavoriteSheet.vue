<script setup lang="ts">
import { FAVORITE_NAME_MAX } from '@core/favorites'
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'

/**
 * Keeps the order in hand as a favorite: its products and quantities under a name, never its prices.
 * The name starts empty, saying what to write (owner, 2026-12-12): no name is made up for them, and none, no save.
 */
defineProps<{ productCount: number; saving: boolean; failed: boolean }>()
const emit = defineEmits<{ save: [name: string] }>()

const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const name = ref('')
const valid = computed(() => name.value.trim().length > 0)

defineExpose({
  open: () => {
    name.value = ''
    sheet.value?.open()
  },
  close: () => sheet.value?.close(),
})
</script>

<template>
  <SheetDialog ref="sheet" :title="t('favorites.saveTitle')">
    <form class="flex flex-col gap-4 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:px-5 sm:pb-5" @submit.prevent="valid && emit('save', name.trim())">
      <div>
        <p class="font-semibold">{{ t('favorites.products', productCount) }}</p>
        <p class="text-sm text-muted">{{ t('favorites.saveHint') }}</p>
      </div>
      <label class="flex flex-col gap-1">
        <span class="font-semibold">{{ t('favorites.name') }}</span>
        <input
          v-model="name"
          data-vaul-no-drag
          class="min-h-12 ui-field px-3 text-base"
          :maxlength="FAVORITE_NAME_MAX"
          :placeholder="t('favorites.namePlaceholder')"
          required
          aria-required="true"
          autocomplete="off"
          enterkeyhint="done"
        />
      </label>
      <p v-if="failed" class="text-sm font-semibold text-problem" role="alert">{{ t('favorites.failed') }}</p>
      <AsyncButton
        type="submit"
        data-vaul-no-drag
        class="raised pressable min-h-12 rounded-lg bg-brand px-4 font-semibold text-on-brand active:bg-brand-press disabled:opacity-60"
        :busy="saving"
        :disabled="!valid"
        :label="t('favorites.save')"
        :busy-label="t('common.saving')"
      />
    </form>
  </SheetDialog>
</template>
