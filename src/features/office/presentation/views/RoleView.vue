<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { onBeforeRouteLeave, onBeforeRouteUpdate, type RouteLocationRaw, useRouter } from 'vue-router'

import { RefusedError } from '@core/orderInput'
import { broughtBy, customerBase, kindGroups, type Permission, permissionGroups, type PermissionGroup as Group, roleKindOf, withBrought } from '@core/permissions'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import ConfirmSheet from '@/shared/ConfirmSheet.vue'
import { useRegion } from '@/shared/region'
import { isNotAllowed } from '@/shared/notAllowed'
import { useRoleChange, useRolesQuery } from '../../data/queries'
import type { RoleChange } from '../../model/roles'
import PermissionGroup from '../components/roles/PermissionGroup.vue'
import ToggleSwitch from '@/shared/ToggleSwitch.vue'
import RoleList from '../components/roles/RoleList.vue'
import OfficeLayout from './OfficeLayout.vue'
import { useRoleWords } from './useRoleWords'

/**
 * One role: its name and what it is for, its permissions in their groups (each folding away, with
 * how many are on), saved together with Save changes or put back with Discard, so a half-made change
 * never takes anyone's access away. Leaving with changes asks first. On a desk the roles are listed
 * beside it. A ready-made role says so and stays; Administrador always may do everything. A role the
 * business made can be copied, and removed once no one holds it. A role is the team's or customers'
 * (owner, 2026-12-06): it shows only its kind's permissions, and a customer role always opens ordering.
 */
const props = defineProps<{ roleId: string }>()
const { t } = useI18n()
const router = useRouter()
const words = useRoleWords()
const roles = useRolesQuery()
const { region, retry } = useRegion(roles)
const change = useRoleChange()
const leaving = useTemplateRef('leaving')
const error = ref<string>()
const removing = ref(false)

const role = computed(() => roles.data.value?.find((item) => item.id === props.roleId))
const listed = computed(() => (roles.data.value ?? []).map((item) => ({ id: item.id, name: words.roleName(item), people: item.people, builtIn: item.ready !== undefined })))
const locked = computed(() => role.value?.ready === 'admin')
/** Its kind never changes: by what it held when saved. */
const kind = computed(() => roleKindOf(role.value?.permissions ?? []))
const groups = computed(() => kindGroups[kind.value].map((group) => [group, permissionGroups[group]] as [Group, readonly Permission[]]))
/** What a customer role always holds, shown on and fixed. */
/** Kept on: a customer role always opens ordering; a permission another one brings stays while that one is on. */
const fixed = (permission: Permission) => (kind.value === 'customer' && customerBase.includes(permission)) || broughtBy(shown.value?.permissions ?? [], permission) !== undefined
/** Why a permission is kept on, said under it. */
const hintOf = (permission: Permission) => {
  const by = broughtBy(shown.value?.permissions ?? [], permission)
  return by ? t('businessSettings.roles.broughtBy', { permission: words.label(by) }) : words.hint(permission)
}

/** The changes not saved yet; none while the role is as saved. */
const draft = ref<{ name: string; description: string; permissions: Permission[] }>()
const saved = computed(() => (role.value ? { name: words.roleName(role.value), description: role.value.description ?? '', permissions: role.value.permissions } : undefined))
const shown = computed(() => draft.value ?? saved.value)
const dirty = computed(() => {
  const [now, was] = [draft.value, saved.value]
  if (!now || !was) return false
  const same = now.permissions.length === was.permissions.length && now.permissions.every((item) => was.permissions.includes(item))
  return now.name.trim() !== was.name || now.description.trim() !== was.description || !same
})
function edit(patch: Partial<NonNullable<typeof draft.value>>) {
  if (saved.value) draft.value = { ...(draft.value ?? saved.value), ...patch }
}
const name = computed({ get: () => shown.value?.name ?? '', set: (value) => edit({ name: value }) })
const description = computed({ get: () => shown.value?.description ?? '', set: (value) => edit({ description: value }) })
function flip(permission: Permission) {
  const held = shown.value?.permissions ?? []
  edit({ permissions: held.includes(permission) ? held.filter((item) => item !== permission) : withBrought([...held, permission]) })
}
function discard() {
  draft.value = undefined
  error.value = undefined
}
watch(() => props.roleId, () => ((removing.value = false), discard()))

function failed(failure: unknown) {
  const refusal = failure instanceof RefusedError ? failure.refusal : undefined
  error.value = isNotAllowed(failure)
    ? t('common.notAllowed')
    : refusal === 'last_manager'
      ? t('businessSettings.roles.lastManager')
      : refusal === 'in_use'
        ? t('businessSettings.roles.inUse')
        : refusal === 'role_kind'
          ? t('businessSettings.roles.wrongKind')
          : refusal === 'drives_route'
          ? t('businessSettings.roles.drivesRoute')
          : refusal === 'invalid'
          ? t('businessSettings.roles.nameTaken')
          : t('businessSettings.roles.notSaved')
}
function run(roleChange: RoleChange, done?: (id: string | undefined) => void) {
  error.value = undefined
  change.mutate(roleChange, { onSuccess: (id) => done?.(id), onError: failed })
}
function save() {
  const [now, was, current] = [draft.value, saved.value, role.value]
  if (!now || !was || !current) return
  // A ready-made role keeps its name in each reader's language until it is really renamed.
  const renamed = now.name.trim() && now.name.trim() !== was.name ? { name: now.name.trim() } : {}
  run({ kind: 'save', id: current.id, ...renamed, description: now.description.trim(), permissions: now.permissions }, discard)
}
function copy() {
  if (!role.value || !shown.value) return
  const from = shown.value
  run({ kind: 'save', name: t('businessSettings.roles.copyName', { name: from.name.trim() }), description: from.description.trim(), permissions: from.permissions }, (id) => {
    discard()
    if (id) void router.push({ name: 'office-role', params: { roleId: id } })
  })
}
function remove() {
  if (!removing.value) {
    removing.value = true
    return
  }
  run({ kind: 'remove', id: props.roleId }, () => (discard(), router.replace({ name: 'office-settings-section', params: { section: 'roles' } })))
}

/** Leaving with changes asks first; Discard goes on where the person was going. */
const going = ref<RouteLocationRaw>()
function ask(to: RouteLocationRaw) {
  if (!dirty.value) return true
  going.value = to
  leaving.value?.open()
  return false
}
onBeforeRouteLeave((to) => ask(to.fullPath))
onBeforeRouteUpdate((to) => ask(to.fullPath))
function leave() {
  const to = going.value
  discard()
  if (to) void router.push(to)
}
const action = 'raised pressable flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg border border-key-edge bg-key font-semibold active:bg-tap disabled:opacity-60'
const field = 'mt-1 w-full ui-field px-3 text-base'
</script>

<template>
  <OfficeLayout :title="role ? words.roleName(role) : t('businessSettings.roles.back')" :back="{ name: 'office-settings-section', params: { section: 'roles' } }">
    <div class="desk:grid desk:h-full desk:grid-cols-[minmax(16rem,22rem)_1fr]">
      <aside class="ui-under-top-bar hidden border-r border-line p-4 desk:block desk:overflow-y-auto" :aria-label="t('businessSettings.roles.title')">
        <RoleList :roles="listed" :chosen="roleId" />
      </aside>
      <div class="ui-under-top-bar desk:overflow-y-auto">
        <div class="mx-auto w-full max-w-[44rem] px-4 pt-4 pb-[calc(var(--shadow-room)+env(safe-area-inset-bottom,0px))] desk:px-6 desk:pt-6 desk:pb-28">
          <AsyncRegion :region="region" shape="form" @retry="retry">
            <p v-if="!role" class="py-10 text-center text-muted">{{ t('businessSettings.roles.notFound') }}</p>
            <template v-else>
              <div class="ui-card space-y-4 rounded-lg p-4">
                <p class="flex flex-wrap items-center gap-2 text-sm text-muted">
                  <span v-if="role.ready" class="inline-flex items-center gap-1 rounded-full bg-well px-2 py-0.5 text-xs font-semibold"><AppIcon name="lock" :size="14" />{{ t('businessSettings.roles.builtIn') }}</span>
                  <span class="rounded-full bg-well px-2 py-0.5 text-xs font-semibold">{{ kind === 'team' ? t('businessSettings.roles.kinds.team') : t('businessSettings.roles.kinds.customer') }}</span>
                  <span>{{ t('businessSettings.roles.people', { n: role.people }, role.people) }}</span>
                </p>
                <label class="block">
                  <span class="font-semibold">{{ t('businessSettings.roles.name') }}</span>
                  <input v-model="name" :class="[field, 'h-12']" maxlength="60" required autocomplete="off" autocapitalize="sentences" />
                </label>
                <label class="block">
                  <span class="font-semibold">{{ t('businessSettings.roles.description') }}</span>
                  <textarea v-model="description" :class="[field, 'min-h-20 py-2.5']" rows="2" maxlength="200" :placeholder="words.readyAbout(role)" autocapitalize="sentences" />
                </label>
              </div>
              <p v-if="locked" class="mt-3 flex items-center gap-2 text-sm text-muted"><AppIcon name="lock" :size="16" />{{ t('businessSettings.roles.adminLocked') }}</p>
              <p v-if="error" class="mt-3 text-sm font-semibold text-problem" role="alert">{{ error }}</p>

              <PermissionGroup
                v-for="[group, permissions] in groups"
                :key="group"
                :title="words.group(group)"
                :count="t('businessSettings.roles.count', { on: permissions.filter((item) => shown?.permissions.includes(item)).length, all: permissions.length })"
              >
                <li v-for="permission in permissions" :key="permission">
                  <ToggleSwitch :label="words.label(permission)" :hint="hintOf(permission)" :on="shown?.permissions.includes(permission) ?? false" :disabled="locked || fixed(permission) || change.isPending.value" @flip="flip(permission)" />
                </li>
              </PermissionGroup>

              <div class="mt-6 flex gap-2">
                <button type="button" :class="action" :disabled="change.isPending.value" @click="copy"><AppIcon name="copy" :size="18" />{{ t('businessSettings.roles.copy') }}</button>
                <button v-if="!role.ready" type="button" class="pressable min-h-12 flex-1 rounded-lg font-semibold text-problem active:bg-problem-tint disabled:opacity-60" :disabled="change.isPending.value" @click="remove">
                  {{ removing ? t('businessSettings.roles.removeAgain') : t('businessSettings.roles.remove') }}
                </button>
              </div>
            </template>
          </AsyncRegion>
        </div>
      </div>
    </div>

    <template v-if="dirty" #bar>
      <div class="flex gap-2">
        <button type="button" :class="action" :disabled="change.isPending.value" @click="discard">{{ t('businessSettings.roles.discard') }}</button>
        <AsyncButton class="raised pressable min-h-12 flex-1 rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60" :busy="change.isPending.value" :label="t('businessSettings.roles.save')" :busy-label="t('common.saving')" @click="save" />
      </div>
    </template>

    <ConfirmSheet ref="leaving" :title="t('businessSettings.roles.leaveTitle')" :action-label="t('businessSettings.roles.discard')" :safe-label="t('businessSettings.roles.leaveKeep')" @confirm="leave" />
  </OfficeLayout>
</template>
