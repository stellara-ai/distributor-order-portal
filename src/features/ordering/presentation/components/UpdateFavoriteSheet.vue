<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import ConfirmSheet from '@/shared/ConfirmSheet.vue'

/**
 * Asked before a favorite takes the order in hand (owner, 2026-12-12), so it is never changed by a slip:
 * what it is, how it goes (on its own, or scheduled, and when next), and what will change, counted.
 */
const { kind, next, added, removed, changed } = defineProps<{
  name: string
  /** How it goes: none for a favorite without days. */
  kind?: 'auto' | 'scheduled'
  /** When it next goes: "Tue, Dec 15 · 9:00 AM". */
  next?: string
  added: number
  removed: number
  changed: number
  saving: boolean
  failed: boolean
}>()
const emit = defineEmits<{ confirm: [] }>()

const { t } = useI18n()
const sheet = useTemplateRef('sheet')

const title = computed(() =>
  kind === 'auto' ? t('favorites.confirmUpdate.title.auto') : kind === 'scheduled' ? t('favorites.confirmUpdate.title.scheduled') : t('favorites.confirmUpdate.title.favorite'),
)
const body = computed(() => {
  if (kind === 'auto') return next ? t('favorites.confirmUpdate.body.autoNext', { next }) : t('favorites.confirmUpdate.body.auto')
  if (kind === 'scheduled') return next ? t('favorites.confirmUpdate.body.scheduledNext', { next }) : t('favorites.confirmUpdate.body.scheduled')
  return t('favorites.confirmUpdate.body.favorite')
})
const changes = computed(() =>
  [
    added > 0 ? t('favorites.confirmUpdate.added', added) : '',
    removed > 0 ? t('favorites.confirmUpdate.removed', removed) : '',
    changed > 0 ? t('favorites.confirmUpdate.changed', changed) : '',
  ].filter(Boolean),
)
const action = computed(() => (added > 0 && removed === 0 && changed === 0 ? t('favorites.confirmUpdate.add', added) : t('favorites.confirmUpdate.save')))

defineExpose({ open: () => sheet.value?.open(), close: () => sheet.value?.close() })
</script>

<template>
  <ConfirmSheet
    ref="sheet"
    :title="title"
    :about="name"
    :body="body"
    :action-label="action"
    :safe-label="t('favorites.confirmUpdate.keep')"
    :destructive="false"
    :busy="saving"
    :busy-label="t('favorites.confirmUpdate.saving')"
    :error="failed ? t('favorites.failed') : undefined"
    :closes-on-confirm="false"
    @confirm="emit('confirm')"
  >
    <ul class="mt-3 space-y-1">
      <li v-for="change in changes" :key="change" class="flex items-center gap-2 font-medium hc:font-semibold">
        <span class="size-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true" />
        {{ change }}
      </li>
    </ul>
  </ConfirmSheet>
</template>
