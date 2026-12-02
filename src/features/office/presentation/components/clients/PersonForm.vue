<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { newPersonChannels, type PersonChannel } from '@core/notifications'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import type { ClientPerson, PersonRoleChoice } from '../../../model/clients'
import ChannelPicker from '../ChannelPicker.vue'
import SettingChoice from '../settings/SettingChoice.vue'
import PersonRoles from './PersonRoles.vue'

/**
 * Adding one of a client's people, who signs in to order, or changing one: name, email (only when
 * adding), phone, the language of their emails (only when adding), and which of the client's
 * locations they order for: all, or the ones ticked; their role, and another at any of those
 * locations; the channels they are told on. Removing is at the bottom, in red, and takes a second
 * tap.
 */
const props = defineProps<{
  locations: { id: string; name: string }[]
  /** The roles a client's person may hold; the first is a new person's. */
  roles: { id: string; name: string; about: string }[]
  saving: boolean
  error?: string
}>()
const emit = defineEmits<{
  invite: [person: { name: string; email: string; phone: string; language: 'en' | 'es'; all: boolean; locations: string[]; channels: PersonChannel[] }, roles: PersonRoleChoice]
  change: [change: { id: string; name: string; phone: string; all: boolean; locations: string[]; channels?: PersonChannel[]; remove: boolean }, roles: PersonRoleChoice]
}>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')

const editing = ref<ClientPerson>()
const name = ref('')
const email = ref('')
const phone = ref('')
const language = ref<'en' | 'es'>('es')
const all = ref(true)
const chosen = ref<string[]>([])
const removing = ref(false)
const channels = ref<PersonChannel[]>([...newPersonChannels])
const missing = ref(false)
const roleId = ref('')
const locationRoles = ref<Record<string, string>>({})
/** The locations they order for, as chosen now. */
const places = computed(() => (all.value ? props.locations : props.locations.filter((place) => chosen.value.includes(place.id))))
function setLocationRole(locationId: string, role: string | null) {
  const next = { ...locationRoles.value }
  if (role) next[locationId] = role
  else delete next[locationId]
  locationRoles.value = next
}

function open(person?: ClientPerson) {
  editing.value = person
  name.value = person?.name ?? ''
  email.value = person?.email ?? ''
  phone.value = person?.phone ?? ''
  language.value = person?.language ?? 'es'
  all.value = person?.all ?? props.locations.length <= 1
  chosen.value = [...(person?.locations ?? [])]
  roleId.value = person?.roleId ?? props.roles[0]?.id ?? ''
  locationRoles.value = { ...(person?.locationRoles ?? {}) }
  channels.value = [...(person?.channels ?? newPersonChannels)]
  removing.value = false
  missing.value = false
  sheet.value?.open()
}
defineExpose({ open, close: () => sheet.value?.close() })

function toggle(id: string) {
  chosen.value = chosen.value.includes(id) ? chosen.value.filter((item) => item !== id) : [...chosen.value, id]
  missing.value = false
}

function submit() {
  if (!all.value && chosen.value.length === 0) {
    missing.value = true
    return
  }
  const where = { all: all.value, locations: all.value ? [] : chosen.value }
  // Another role only where they still order.
  const roles = { roleId: roleId.value, locationRoles: Object.fromEntries(places.value.flatMap((place) => (locationRoles.value[place.id] ? [[place.id, locationRoles.value[place.id]!]] : []))) }
  if (editing.value) emit('change', { id: editing.value.id, name: name.value, phone: phone.value, ...where, channels: channels.value, remove: false }, roles)
  else emit('invite', { name: name.value, email: email.value, phone: phone.value, language: language.value, ...where, channels: channels.value }, roles)
}
const field = 'mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base'
</script>

<template>
  <SheetDialog ref="sheet" :title="editing ? t('businessSettings.clients.personEdit') : t('businessSettings.clients.personNew')">
    <form class="space-y-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]" @submit.prevent="submit">
      <label class="block">
        <span class="font-semibold">{{ t('businessSettings.clients.name') }}</span>
        <input v-model="name" :class="field" maxlength="80" required autocomplete="off" autocapitalize="words" />
      </label>
      <label v-if="!editing" class="block">
        <span class="font-semibold">{{ t('businessSettings.clients.email') }}</span>
        <span class="block text-sm text-muted">{{ t('businessSettings.clients.emailHint') }}</span>
        <input v-model="email" type="email" inputmode="email" :class="field" maxlength="254" required autocomplete="off" />
      </label>
      <p v-else class="text-muted [overflow-wrap:anywhere]">{{ editing.email }}</p>
      <label class="block">
        <span class="font-semibold">{{ t('businessSettings.clients.phone') }}</span>
        <input v-model="phone" type="tel" inputmode="tel" :class="field" maxlength="40" autocomplete="off" />
      </label>
      <div v-if="!editing">
        <p class="mb-1 font-semibold">{{ t('businessSettings.clients.personLanguage') }}</p>
        <SettingChoice :label="t('businessSettings.clients.personLanguage')" :options="[{ value: 'es', label: 'Español' }, { value: 'en', label: 'English' }]" :value="language" @choose="language = $event" />
      </div>
      <div>
        <p class="mb-1 font-semibold">{{ t('businessSettings.clients.where') }}</p>
        <SettingChoice
          :label="t('businessSettings.clients.where')"
          :options="[
            { value: 'all', label: t('businessSettings.clients.allLocations') },
            { value: 'some', label: t('businessSettings.clients.someLocations') },
          ]"
          :value="all ? 'all' : 'some'"
          @choose="(all = $event === 'all'), (missing = false)"
        />
        <p v-if="!all" class="mt-1.5 text-sm text-muted">{{ t('businessSettings.clients.someHint') }}</p>
        <ul v-if="!all" class="mt-2 divide-y divide-line rounded-lg border border-line">
          <li v-for="location in locations" :key="location.id">
            <button type="button" class="pressable flex min-h-12 w-full items-center gap-3 px-3 text-left active:bg-tap" :aria-pressed="chosen.includes(location.id)" @click="toggle(location.id)">
              <span class="flex size-6 shrink-0 items-center justify-center rounded-md border" :class="chosen.includes(location.id) ? 'border-brand bg-brand text-on-brand' : 'border-edge'">
                <AppIcon v-if="chosen.includes(location.id)" name="check" :size="16" />
              </span>
              <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ location.name }}</span>
            </button>
          </li>
        </ul>
        <p v-if="missing" class="mt-1.5 text-sm font-semibold text-problem" role="alert">{{ t('businessSettings.clients.chooseOne') }}</p>
      </div>
      <PersonRoles :key="editing?.id ?? 'new'" :roles="roles" :places="places" :role-id="roleId" :location-roles="locationRoles" @role="roleId = $event" @location-role="setLocationRole" />
      <ChannelPicker :value="channels" @change="channels = $event" />
      <p v-if="error" class="text-sm font-semibold text-problem" role="alert">{{ error }}</p>
      <AsyncButton type="submit" class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60" :busy="saving" :label="editing ? t('businessSettings.clients.save') : t('businessSettings.clients.addPerson')" :busy-label="t('common.saving')" />
      <button
        v-if="editing"
        type="button"
        class="pressable min-h-11 w-full rounded-lg font-semibold text-problem active:bg-problem-tint"
        :disabled="saving"
        @click="removing ? emit('change', { id: editing.id, name, phone, all, locations: chosen, remove: true }, { roleId, locationRoles: {} }) : (removing = true)"
      >
        {{ removing ? t('businessSettings.clients.removeAgain') : t('businessSettings.clients.remove') }}
      </button>
    </form>
  </SheetDialog>
</template>
