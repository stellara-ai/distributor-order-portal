<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * A client's person's role, chosen from the roles that open ordering, each with its line; and, when
 * they order for more than one location, another role at any of them ("only sees the banquet
 * location"), folded away until one is set.
 */
const props = defineProps<{
  roles: { id: string; name: string; about: string }[]
  /** The locations they order for. */
  places: { id: string; name: string }[]
  roleId: string
  locationRoles: Record<string, string>
}>()
const emit = defineEmits<{ role: [roleId: string]; locationRole: [locationId: string, roleId: string | null] }>()
const { t } = useI18n()
const open = ref(Object.keys(props.locationRoles).length > 0)
const shown = computed(() => open.value || props.places.some((place) => props.locationRoles[place.id]))
</script>

<template>
  <div>
    <p class="mb-1 font-semibold" id="person-role">{{ t('businessSettings.roles.role') }}</p>
    <ul class="divide-y divide-line rounded-lg border border-line" role="radiogroup" aria-labelledby="person-role">
      <li v-for="role in roles" :key="role.id">
        <button type="button" role="radio" class="pressable flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left active:bg-tap" :aria-checked="role.id === roleId" @click="emit('role', role.id)">
          <span class="flex size-5 shrink-0 items-center justify-center rounded-full border-2" :class="role.id === roleId ? 'border-brand' : 'border-edge'">
            <span v-if="role.id === roleId" class="size-2.5 rounded-full bg-brand" />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block font-semibold [overflow-wrap:anywhere]">{{ role.name }}</span>
            <span v-if="role.about" class="block text-sm text-muted [overflow-wrap:anywhere]">{{ role.about }}</span>
          </span>
        </button>
      </li>
    </ul>

    <template v-if="places.length > 1 && roles.length > 1">
      <button v-if="!shown" type="button" class="pressable mt-2 -ml-1 flex min-h-11 items-center gap-1.5 rounded-lg px-1 font-semibold text-brand-text active:bg-tap" @click="open = true">
        <AppIcon name="plus" :size="18" />{{ t('businessSettings.roles.otherAt') }}
      </button>
      <div v-else class="mt-3">
        <p class="mb-1 font-semibold">{{ t('businessSettings.roles.otherAt') }}</p>
        <ul class="divide-y divide-line rounded-lg border border-line">
          <li v-for="place in places" :key="place.id" class="flex min-h-12 items-center gap-3 px-3 py-1.5">
            <label :for="`role-at-${place.id}`" class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ place.name }}</label>
            <select
              :id="`role-at-${place.id}`"
              class="h-11 max-w-[55%] shrink-0 rounded-lg border border-edge bg-chosen px-2 text-base"
              :value="locationRoles[place.id] ?? ''"
              @change="emit('locationRole', place.id, ($event.target as HTMLSelectElement).value || null)"
            >
              <option value="">{{ t('businessSettings.roles.ownRole') }}</option>
              <option v-for="role in roles" :key="role.id" :value="role.id">{{ role.name }}</option>
            </select>
          </li>
        </ul>
      </div>
    </template>
  </div>
</template>
