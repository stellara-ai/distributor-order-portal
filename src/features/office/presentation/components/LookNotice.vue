<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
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
  <div v-if="order.look && open" class="rounded-lg bg-waiting-tint px-4 py-2">
    <div class="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2">
      <p class="flex min-w-0 flex-1 items-center gap-2 font-semibold text-waiting">
        <AppIcon name="eye" :size="18" class="shrink-0" />{{ t('office.flags.needsLook') }}
      </p>
      <AsyncButton
        v-if="look.allowed"
        :busy="busy"
        :disabled="look.disabled"
        :label="t('office.look.handled')"
        :busy-label="t('office.look.handling')"
        class="raised pressable flex min-h-11 shrink-0 items-center rounded-lg border border-key-edge bg-key px-4 font-semibold active:bg-tap disabled:opacity-60"
        @click="emit('handled')"
      />
    </div>
    <p v-if="failed" class="pb-1 text-sm font-semibold text-problem" role="alert">{{ look.notAllowed ? t('common.notAllowed') : t('office.look.failed') }}</p>
  </div>
  <p v-else-if="order.look?.handledAt" class="flex items-center gap-2 text-sm text-muted [overflow-wrap:anywhere]">
    <AppIcon name="check" :size="16" class="shrink-0" />{{
      order.look.handledBy ? t('office.look.handledBy', { name: order.look.handledBy, time: format.dateTime(order.look.handledAt) }) : t('office.look.handledAt', { time: format.dateTime(order.look.handledAt) })
    }}
  </p>
</template>
