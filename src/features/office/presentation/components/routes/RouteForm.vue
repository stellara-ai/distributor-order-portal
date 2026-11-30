<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import SettingChoice from '../settings/SettingChoice.vue'

/**
 * Making a route, or renaming it and choosing its driver: the drivers first, then the office, who
 * may also drive. Removing it is at the bottom, in red, and takes a second tap: its kitchens go on
 * no route until placed again.
 */
const props = defineProps<{ drivers: { id: string; name: string }[]; saving: boolean; error?: string }>()
const emit = defineEmits<{ save: [route: { id?: string; name: string; driverId: string | null }]; remove: [id: string] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')

const editing = ref<string>()
const name = ref('')
/** '' stands for no driver yet. */
const driver = ref('')
const removing = ref(false)

function open(route?: { id: string; name: string; driverId: string | null }) {
  editing.value = route?.id
  name.value = route?.name ?? ''
  driver.value = route?.driverId ?? props.drivers[0]?.id ?? ''
  removing.value = false
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

function submit() {
  emit('save', { ...(editing.value ? { id: editing.value } : {}), name: name.value, driverId: driver.value || null })
}
</script>

<template>
  <SheetDialog ref="sheet" :title="editing ? t('businessSettings.routes.editTitle') : t('businessSettings.routes.newTitle')">
    <form class="space-y-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]" @submit.prevent="submit">
      <label class="block">
        <span class="font-semibold">{{ t('businessSettings.routes.name') }}</span>
        <input v-model="name" class="mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base" maxlength="60" required autocomplete="off" autocapitalize="words" />
      </label>
      <div>
        <p class="mb-1 font-semibold">{{ t('businessSettings.routes.driver') }}</p>
        <SettingChoice
          :label="t('businessSettings.routes.driver')"
          :options="[...drivers.map((person) => ({ value: person.id, label: person.name })), { value: '', label: t('businessSettings.routes.noDriver') }]"
          :value="driver"
          @choose="driver = $event"
        />
      </div>
      <p v-if="error" class="text-sm font-semibold text-problem" role="alert">{{ error }}</p>
      <AsyncButton
        type="submit"
        class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60"
        :busy="saving"
        :label="t('businessSettings.routes.save')"
        :busy-label="t('common.saving')"
      />
      <button
        v-if="editing"
        type="button"
        class="pressable min-h-11 w-full rounded-lg font-semibold text-problem active:bg-problem-tint"
        :disabled="saving"
        @click="removing ? emit('remove', editing) : (removing = true)"
      >
        {{ removing ? t('businessSettings.routes.removeAgain') : t('businessSettings.routes.remove') }}
      </button>
    </form>
  </SheetDialog>
</template>
