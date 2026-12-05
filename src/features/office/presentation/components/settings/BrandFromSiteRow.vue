<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'
import type { SiteOutcome } from '../../../model/settings'
import SettingRow from './SettingRow.vue'

/**
 * The website the business's look is taken from: typed, then Get brand. Says what was set and
 * what the site did not have, with Undo; or why the site could not be read.
 */
defineProps<{ busy: boolean; outcome?: SiteOutcome; problem?: string }>()
const emit = defineEmits<{ take: [website: string]; undo: [] }>()
const { t } = useI18n()
const website = ref('')
</script>

<template>
  <SettingRow :label="t('businessSettings.brand.fromSite.label')" :hint="t('businessSettings.brand.fromSite.hint')" for-id="brand-website" :error="problem">
    <form class="flex flex-wrap items-center gap-3" @submit.prevent="emit('take', website)">
      <input
        id="brand-website"
        v-model="website"
        type="text"
        inputmode="url"
        autocomplete="url"
        autocapitalize="off"
        spellcheck="false"
        :placeholder="t('businessSettings.brand.fromSite.placeholder')"
        class="min-h-11 w-full max-w-72 rounded-lg border border-edge bg-chosen px-3 text-base"
      />
      <AsyncButton
        type="submit"
        class="pressable raised inline-flex min-h-11 items-center justify-center rounded-lg bg-brand px-4 font-semibold text-on-brand disabled:opacity-60"
        :busy="busy"
        :disabled="website.trim() === ''"
        :label="t('businessSettings.brand.fromSite.take')"
        :busy-label="t('businessSettings.brand.fromSite.taking')"
      />
    </form>
    <div v-if="outcome" class="ui-motion-enter mt-2 flex flex-wrap items-start gap-x-3 gap-y-1 text-sm" role="status">
      <p class="min-w-0 flex-1">
        <span v-if="outcome.set.length > 0" class="block text-ok">{{ t('businessSettings.brand.fromSite.set', { site: outcome.website, list: outcome.set.join(', ') }) }}</span>
        <span v-else class="block">{{ t('businessSettings.brand.fromSite.nothingNew', { site: outcome.website }) }}</span>
        <span v-if="outcome.missing.length > 0" class="block text-muted">{{ t('businessSettings.brand.fromSite.missing', { list: outcome.missing.join(', ') }) }}</span>
      </p>
      <button v-if="outcome.undo.length > 0" type="button" class="pressable min-h-11 rounded-lg px-3 font-semibold text-brand-text active:bg-brand-tint" @click="emit('undo')">
        {{ t('businessSettings.brand.fromSite.undo') }}
      </button>
    </div>
  </SettingRow>
</template>
