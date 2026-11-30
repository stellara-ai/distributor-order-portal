<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { RefusedError } from '@core/orderInput'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useRegion } from '@/shared/region'
import SheetDialog from '@/shared/SheetDialog.vue'
import { isNotAllowed } from '@/shared/notAllowed'
import { useRoleChange, useRolesQuery } from '../../data/queries'
import RoleList from '../components/roles/RoleList.vue'
import { useRoleWords } from './useRoleWords'

/**
 * Negocio, Roles: each role with how many people hold it, opening its page; and a new one, named
 * first, its permissions chosen on its page.
 */
const { t } = useI18n()
const router = useRouter()
const words = useRoleWords()
const roles = useRolesQuery()
const { region, retry } = useRegion(roles)
const listed = computed(() => (roles.data.value ?? []).map((role) => ({ id: role.id, name: words.roleName(role), people: role.people, builtIn: role.ready !== undefined })))
const change = useRoleChange()
const naming = useTemplateRef('naming')
const name = ref('')
const error = ref<string>()

function add() {
  change.mutate(
    { kind: 'save', name: name.value, permissions: [] },
    {
      onSuccess(id) {
        naming.value?.close()
        if (id) void router.push({ name: 'office-role', params: { roleId: id } })
      },
      onError: (failure) => (error.value = isNotAllowed(failure) ? t('common.notAllowed') : failure instanceof RefusedError && failure.refusal === 'invalid' ? t('businessSettings.roles.nameTaken') : t('businessSettings.roles.notSaved')),
    },
  )
}
</script>

<template>
  <div class="px-4 py-3.5">
    <AsyncRegion :region="region" :count="5" @retry="retry">
      <RoleList :roles="listed" />
    </AsyncRegion>
    <button type="button" class="raised pressable mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-key-edge bg-key font-semibold active:bg-tap" @click="(name = ''), (error = undefined), naming?.open()">
      <AppIcon name="plus" :size="20" />{{ t('businessSettings.roles.add') }}
    </button>

    <SheetDialog ref="naming" :title="t('businessSettings.roles.newTitle')">
      <form class="space-y-4 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]" @submit.prevent="add">
        <label class="block">
          <span class="font-semibold">{{ t('businessSettings.roles.name') }}</span>
          <input v-model="name" class="mt-1 h-12 w-full rounded-lg border border-edge bg-chosen px-3 text-base" maxlength="60" required autocomplete="off" autocapitalize="sentences" />
        </label>
        <p v-if="error" class="text-sm font-semibold text-problem" role="alert">{{ error }}</p>
        <AsyncButton type="submit" class="raised pressable min-h-12 w-full rounded-lg bg-brand font-bold text-on-brand active:bg-brand-press disabled:opacity-60" :busy="change.isPending.value" :label="t('businessSettings.roles.add')" :busy-label="t('common.saving')" />
      </form>
    </SheetDialog>
  </div>
</template>
