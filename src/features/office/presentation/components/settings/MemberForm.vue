<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { newPersonChannels, type PersonChannel } from '@core/notifications'
import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import type { Member, MemberChange, NewMember } from '../../../model/settings'
import ChannelPicker from '../ChannelPicker.vue'
import SettingChoice from './SettingChoice.vue'

/**
 * Adding one of the business's people, or changing someone: name, email (only when adding), phone,
 * role, the channels they are told on, and the language their emails come in. Removing is at the
 * bottom, in red.
 */
const emit = defineEmits<{ invite: [member: NewMember]; change: [change: MemberChange] }>()
/** The roles they may hold; a new person starts on the first that does not open the office. */
const props = defineProps<{ saving: boolean; error?: string; roles: { id: string; name: string; office: boolean }[] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')

/** Removing takes a second tap, so a slip never removes anything. */
const removing = ref(false)
const editing = ref<Member>()
const name = ref('')
const email = ref('')
const phone = ref('')
const roleId = ref('')
const language = ref<'en' | 'es'>('es')
const channels = ref<PersonChannel[]>([...newPersonChannels])

function open(member?: Member) {
  editing.value = member
  removing.value = false
  name.value = member?.name ?? ''
  email.value = member?.email ?? ''
  phone.value = member?.phone ?? ''
  channels.value = [...(member?.channels ?? newPersonChannels)]
  roleId.value = member?.roleId ?? props.roles.find((item) => !item.office)?.id ?? props.roles[0]?.id ?? ''
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

function submit() {
  if (editing.value) emit('change', { id: editing.value.id, name: name.value, phone: phone.value, roleId: roleId.value, channels: channels.value, remove: false })
  else emit('invite', { name: name.value, email: email.value, phone: phone.value, roleId: roleId.value, language: language.value, channels: channels.value })
}

const field = 'mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base'
</script>

<template>
  <SheetDialog ref="sheet" :title="editing ? t('businessSettings.users.edit') : t('businessSettings.users.add')">
    <form class="space-y-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]" @submit.prevent="submit">
      <label class="block">
        <span class="font-semibold">{{ t('businessSettings.users.name') }}</span>
        <input v-model="name" :class="field" maxlength="80" required autocomplete="off" autocapitalize="words" />
      </label>
      <label v-if="!editing" class="block">
        <span class="font-semibold">{{ t('businessSettings.users.email') }}</span>
        <span class="block text-sm text-muted">{{ t('businessSettings.users.emailHint') }}</span>
        <input v-model="email" type="email" inputmode="email" :class="field" maxlength="254" required autocomplete="off" />
      </label>
      <p v-else class="text-muted">{{ editing.email }}</p>
      <label class="block">
        <span class="font-semibold">{{ t('businessSettings.users.phone') }}</span>
        <input v-model="phone" type="tel" inputmode="tel" :class="field" maxlength="40" autocomplete="off" />
      </label>
      <div>
        <p class="mb-1 font-semibold">{{ t('businessSettings.roles.role') }}</p>
        <SettingChoice :label="t('businessSettings.roles.role')" :options="roles.map((item) => ({ value: item.id, label: item.name }))" :value="roleId" @choose="roleId = $event" />
      </div>
      <ChannelPicker :value="channels" @change="channels = $event" />
      <div v-if="!editing">
        <p class="mb-1 font-semibold">{{ t('businessSettings.users.language') }}</p>
        <SettingChoice
          :label="t('businessSettings.users.language')"
          :options="[
            { value: 'es', label: 'Español' },
            { value: 'en', label: 'English' },
          ]"
          :value="language"
          @choose="language = $event"
        />
      </div>
      <p v-if="error" class="text-sm font-semibold text-problem" role="alert">{{ error }}</p>
      <AsyncButton
        type="submit"
        class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60"
        :busy="saving"
        :label="editing ? t('businessSettings.users.save') : t('businessSettings.users.addButton')"
        :busy-label="t('common.saving')"
      />
      <button
        v-if="editing && !editing.you"
        type="button"
        class="pressable min-h-11 w-full rounded-lg font-semibold text-problem active:bg-problem-tint"
        :disabled="saving"
        @click="removing ? emit('change', { id: editing.id, name, phone, remove: true }) : (removing = true)"
      >
        {{ removing ? t('businessSettings.removeAgain') : t('businessSettings.users.remove') }}
      </button>
    </form>
  </SheetDialog>
</template>
