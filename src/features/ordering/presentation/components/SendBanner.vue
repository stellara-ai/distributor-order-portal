<script setup lang="ts">
import type { SendAnswer } from '@core/scheduledSends'
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import BannerAction from '@/shared/BannerAction.vue'
import ConfirmSheet from '@/shared/ConfirmSheet.vue'
import TopBanner from '@/shared/TopBanner.vue'

/**
 * A favorite's send of today that needs no one, or someone: told of (it goes at its time; stop this
 * one, or stop it sending on its own), or held and asking (send it, or not; we wait until ordering
 * closes). Above every other prompt on the usual list. Sending it and stopping it for good each ask
 * first: an icon alone is easy to press by mistake.
 */
defineProps<{
  kind: 'held' | 'heads_up'
  /** The sentence that says what is happening, ready to show. */
  words: string
  busy: boolean
  failed: boolean
  locked: boolean
}>()
const emit = defineEmits<{ answer: [answer: SendAnswer]; open: [] }>()

const { t } = useI18n()
const sendSheet = useTemplateRef('sendSheet')
const stopSheet = useTemplateRef('stopSheet')
</script>

<template>
  <TopBanner icon="repeat" :tone="kind === 'held' ? 'warning' : 'info'" :label="t('favorites.auto.label')">
    <p class="font-semibold">{{ words }}</p>
    <p v-if="kind === 'held'" class="text-sm text-muted">{{ t('favorites.auto.wait') }}</p>
    <p v-if="failed" class="text-sm font-semibold text-problem" role="alert">{{ t('favorites.auto.failed') }}</p>
    <template #actions>
      <BannerAction kind="edit" :label="t('favorites.openIt')" @press="emit('open')" />
      <template v-if="kind === 'held'">
        <BannerAction kind="no" :label="t('favorites.auto.dontSend')" :disabled="busy" @press="emit('answer', 'dont_send')" />
        <BannerAction kind="yes" :label="t('favorites.auto.send')" :busy="busy" :disabled="locked" @press="sendSheet?.open()" />
      </template>
      <template v-else>
        <BannerAction kind="remove" :label="t('favorites.auto.stopAll')" :disabled="busy" @press="stopSheet?.open()" />
        <BannerAction kind="no" :label="t('favorites.auto.stop')" :busy="busy" @press="emit('answer', 'stop')" />
      </template>
    </template>
  </TopBanner>
  <ConfirmSheet
    ref="sendSheet"
    :title="t('favorites.auto.sendTitle')"
    :about="words"
    :action-label="t('favorites.auto.send')"
    :safe-label="t('favorites.auto.notNow')"
    :destructive="false"
    @confirm="emit('answer', 'send')"
  />
  <ConfirmSheet
    ref="stopSheet"
    :title="t('favorites.auto.stopAllTitle')"
    :body="t('favorites.auto.stopAllBody')"
    :action-label="t('favorites.auto.stopAll')"
    :safe-label="t('favorites.auto.keepSending')"
    @confirm="emit('answer', 'stop_schedule')"
  />
</template>
