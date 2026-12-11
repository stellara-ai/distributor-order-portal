<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import BannerAction from '@/shared/BannerAction.vue'
import TopBanner from '@/shared/TopBanner.vue'
import { useFormat } from '@/shared/format'
import type { OfficeOrder } from '../../model'
import type { LookHandling } from './lookHandling'

/**
 * An order signed with a reason the business said needs a look (owner, 2026-12-06): it says so,
 * beside the signature, with Handled for whoever may change orders; once handled, who did and when.
 * The office's alone: customers never see it.
 */
const props = defineProps<{ order: OfficeOrder; look: LookHandling }>()
const emit = defineEmits<{ handled: [] }>()
const { t } = useI18n()
const format = useFormat()

const open = computed(() => props.order.look !== undefined && props.order.look.handledAt === undefined)
const busy = computed(() => props.look.saving === props.order.reference)
const failed = computed(() => props.look.failed === props.order.reference)
</script>

<template>
  <TopBanner v-if="order.look && open" icon="eye" tone="waiting" class="mt-0!" :label="t('office.flags.needsLook')">
    <p class="font-semibold">{{ t('office.flags.needsLook') }}</p>
    <p v-if="failed" class="text-sm font-semibold text-problem" role="alert">{{ look.notAllowed ? t('common.notAllowed') : t('office.look.failed') }}</p>
    <template #actions>
      <BannerAction v-if="look.allowed" kind="yes" :label="t('office.look.handled')" :busy="busy" :disabled="look.disabled" @press="emit('handled')" />
    </template>
  </TopBanner>
  <p v-else-if="order.look?.handledAt" class="flex items-center gap-2 text-sm text-muted [overflow-wrap:anywhere]">
    <AppIcon name="check" :size="16" class="shrink-0" />{{
      order.look.handledBy ? t('office.look.handledBy', { name: order.look.handledBy, time: format.dateTime(order.look.handledAt) }) : t('office.look.handledAt', { time: format.dateTime(order.look.handledAt) })
    }}
  </p>
</template>
