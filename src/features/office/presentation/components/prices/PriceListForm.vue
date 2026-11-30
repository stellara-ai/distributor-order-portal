<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import ToggleSwitch from '@/shared/ToggleSwitch.vue'
import SettingChoice from '../settings/SettingChoice.vue'

/**
 * Making a price list (empty, or a copy of another's prices), or renaming one; making it the one
 * new clients start with. Removing it is at the bottom, in red, and takes a second tap; a list a
 * client, a location or the default uses is refused, and the error says so.
 */
const props = defineProps<{ lists: { id: string; name: string }[]; saving: boolean; error?: string }>()
const emit = defineEmits<{ save: [list: { id?: string; name: string; copyFrom?: string; isDefault: boolean }]; remove: [id: string] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')

const editing = ref<string>()
const name = ref('')
/** '' starts the list empty. */
const copyFrom = ref('')
const isDefault = ref(false)
const removing = ref(false)

function open(list?: { id: string; name: string; isDefault: boolean }) {
  editing.value = list?.id
  name.value = list?.name ?? ''
  copyFrom.value = props.lists[0]?.id ?? ''
  isDefault.value = list?.isDefault ?? false
  removing.value = false
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

function submit() {
  emit('save', { ...(editing.value ? { id: editing.value } : {}), name: name.value, ...(!editing.value && copyFrom.value ? { copyFrom: copyFrom.value } : {}), isDefault: isDefault.value })
}
</script>

<template>
  <SheetDialog ref="sheet" :title="editing ? t('businessSettings.prices.editTitle') : t('businessSettings.prices.newTitle')">
    <form class="space-y-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]" @submit.prevent="submit">
      <label class="block">
        <span class="font-semibold">{{ t('businessSettings.prices.name') }}</span>
        <input v-model="name" class="mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base" maxlength="80" required autocomplete="off" autocapitalize="words" />
      </label>
      <div v-if="!editing && lists.length > 0">
        <p class="mb-1 font-semibold">{{ t('businessSettings.prices.startFrom') }}</p>
        <SettingChoice
          :label="t('businessSettings.prices.startFrom')"
          :options="[...lists.map((list) => ({ value: list.id, label: t('businessSettings.prices.copyOf', { name: list.name }) })), { value: '', label: t('businessSettings.prices.empty') }]"
          :value="copyFrom"
          @choose="copyFrom = $event"
        />
      </div>
      <div class="rounded-lg border border-line">
        <ToggleSwitch :label="t('businessSettings.prices.default')" :hint="t('businessSettings.prices.defaultHint')" :on="isDefault" @flip="isDefault = !isDefault" />
      </div>
      <p v-if="error" class="text-sm font-semibold text-problem" role="alert">{{ error }}</p>
      <AsyncButton type="submit" class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60" :busy="saving" :label="t('businessSettings.prices.save')" :busy-label="t('common.saving')" />
      <button v-if="editing" type="button" class="pressable min-h-11 w-full rounded-lg font-semibold text-problem active:bg-problem-tint" :disabled="saving" @click="removing ? emit('remove', editing) : (removing = true)">
        {{ removing ? t('businessSettings.prices.removeAgain') : t('businessSettings.prices.remove') }}
      </button>
    </form>
  </SheetDialog>
</template>
