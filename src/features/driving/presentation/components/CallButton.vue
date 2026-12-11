<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatPhone } from '@core/phone'
import AppIcon from '@/shared/AppIcon.vue'
import SheetDialog from '@/shared/SheetDialog.vue'

/**
 * Call someone at the stop. One number rings straight away; several (whoever receives, and each
 * order's sender) open a drawer that slides up, one large row per person, saying who they are.
 */
const props = defineProps<{ people: { key: string; name: string; detail: string; phone: string }[] }>()
const { t } = useI18n()
const sheet = useTemplateRef('sheet')

const button = 'raised pressable flex min-h-14 w-full items-center px-4 justify-center gap-2 rounded-lg border border-key-edge bg-key text-lg font-semibold active:bg-tap'
const only = () => (props.people.length === 1 ? props.people[0] : undefined)
</script>

<template>
  <a v-if="only()" :href="`tel:${only()?.phone}`" :class="button">
    <AppIcon name="phone" :size="24" />{{ t('drive.stop.call') }}
  </a>
  <template v-else-if="people.length > 1">
    <button type="button" :class="button" @click="sheet?.open()">
      <AppIcon name="phone" :size="24" />{{ t('drive.stop.call') }}
    </button>
    <SheetDialog width="compact" ref="sheet" :title="t('drive.call.title')">
      <ul class="space-y-2 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
        <li v-for="person in people" :key="person.key">
          <a
            :href="`tel:${person.phone}`"
            class="raised pressable flex min-h-16 items-center gap-3 rounded-lg border border-key-edge bg-key px-4 py-2 active:bg-tap"
            @click="sheet?.close()"
          >
            <AppIcon name="phone" :size="24" class="text-secondary-text" />
            <span class="min-w-0 flex-1">
              <span class="block text-lg font-semibold [overflow-wrap:anywhere]">{{ person.name }}</span>
              <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ person.detail }}</span>
            </span>
            <span class="tabular shrink-0 whitespace-nowrap text-muted">{{ formatPhone(person.phone) }}</span>
          </a>
        </li>
      </ul>
    </SheetDialog>
  </template>
</template>
