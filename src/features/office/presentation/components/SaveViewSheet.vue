<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import ToggleSwitch from '@/shared/ToggleSwitch.vue'

/**
 * Keeping the search on screen as a view, or changing one of the person's own: its name, and whether
 * the whole office sees it. Save above Cancel, nearest the thumb; a view being changed can also be
 * removed. What went wrong is said above the buttons, and the sheet stays.
 */
const props = defineProps<{ busy: boolean; error?: string }>()
const emit = defineEmits<{ save: [change: { id?: string; name: string; shared: boolean }]; remove: [id: string]; close: [] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')
const field = useTemplateRef<HTMLInputElement>('field')

const id = ref<string>()
const name = ref('')
const shared = ref(false)
const missing = ref(false)

function open(view?: { id: string; name: string; shared: boolean }) {
  id.value = view?.id
  name.value = view?.name ?? ''
  shared.value = view?.shared ?? false
  missing.value = false
  sheet.value?.open()
  void nextTick(() => requestAnimationFrame(() => requestAnimationFrame(() => field.value?.focus())))
}
defineExpose({ open, close: () => sheet.value?.close() })

function save() {
  const said = name.value.trim()
  if (!said) {
    missing.value = true
    return
  }
  emit('save', { ...(id.value ? { id: id.value } : {}), name: said, shared: shared.value })
}
const shownError = computed(() => (missing.value ? t('views.needName') : props.error))
</script>

<template>
  <SheetDialog ref="sheet" :title="id ? t('views.editTitle') : t('views.saveTitle')" @close="emit('close')">
    <form class="px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:px-5 sm:pb-5" novalidate @submit.prevent="save">
      <label class="block" data-vaul-no-drag>
        <span class="quiet-label">{{ t('views.name') }}</span>
        <input ref="field" v-model="name" class="mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base" maxlength="40" autocomplete="off" enterkeyhint="done" @input="missing = false" />
      </label>
      <div class="mt-3" data-vaul-no-drag>
        <ToggleSwitch :label="t('views.shared')" :hint="t('views.sharedHint')" :on="shared" flush @flip="shared = !shared" />
      </div>
      <p v-if="shownError" class="mt-3 text-sm font-semibold text-problem" role="alert">{{ shownError }}</p>
      <div class="mt-5 flex flex-col gap-2">
        <AsyncButton data-vaul-no-drag type="submit" class="raised pressable min-h-12 rounded-lg bg-brand px-4 font-semibold text-on-brand active:bg-brand-press disabled:opacity-60" :busy="busy" :label="t('views.save')" :busy-label="t('common.saving')" />
        <button type="button" data-vaul-no-drag class="raised pressable min-h-12 rounded-lg border border-key-edge bg-key px-4 font-normal hc:font-semibold active:bg-tap" @click="sheet?.close()">
          {{ t('views.cancel') }}
        </button>
        <button v-if="id" type="button" data-vaul-no-drag class="pressable mt-2 min-h-12 rounded-lg px-4 font-semibold text-problem active:bg-problem-tint disabled:opacity-60" :disabled="busy" @click="emit('remove', id)">
          {{ t('views.remove') }}
        </button>
      </div>
    </form>
  </SheetDialog>
</template>
