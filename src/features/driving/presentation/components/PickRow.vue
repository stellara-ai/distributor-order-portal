<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import ProductThumb from '@/shared/ProductThumb.vue'

/**
 * One thing to put on the truck: the number first and biggest, then what it is. The whole row is
 * one button: tap it when it is on the truck, tap again to take the tick off. Where it goes to
 * more than one stop, the split is written under it, never hidden.
 */
defineProps<{
  quantity: string
  /** The widest number in the list, in characters: every number takes that width. */
  digits?: number
  name: string
  unit?: string
  /** Where it goes, already written: "2 Main kitchen · 3 Cafeteria". */
  split?: string
  loaded: boolean
  /** The office changed it after it was loaded. */
  changed: boolean
  /** Something asked for that is not in the catalog. */
  special?: boolean
  /** The product's photo; empty for one without; absent when the business shows no photos. */
  photo?: string
}>()
const emit = defineEmits<{ toggle: [] }>()
const { t } = useI18n()
</script>

<template>
  <button
    type="button"
    class="pressable flex w-full items-center gap-3 px-3 py-3 text-left active:bg-tap"
    :aria-pressed="loaded"
    @click="emit('toggle')"
  >
    <span
      class="flex size-10 shrink-0 items-center justify-center rounded-full border-2"
      :class="loaded ? 'border-brand bg-brand text-on-brand' : 'border-line-strong text-transparent'"
      aria-hidden="true"
    >
      <AppIcon name="check" :size="24" />
    </span>
    <span class="tabular shrink-0 text-right text-[1.75rem] leading-none font-bold" :class="loaded ? 'text-muted' : 'text-ink'" :style="{ minWidth: `${digits ?? 2}ch` }">{{ quantity }}</span>
    <ProductThumb v-if="photo !== undefined" :src="photo || undefined" :class="loaded ? 'opacity-60' : ''" />
    <span class="min-w-0 flex-1">
      <span class="block text-lg leading-snug font-semibold [overflow-wrap:anywhere]" :class="loaded ? 'text-muted' : ''">{{ name }}</span>
      <span v-if="unit || special" class="block text-muted">{{ special ? t('drive.load.special') : unit }}</span>
      <span v-if="split" class="block text-sm text-muted [overflow-wrap:anywhere]">{{ split }}</span>
      <span v-if="changed" class="mt-1 inline-flex items-center gap-1 rounded-md bg-waiting-tint px-2 py-0.5 text-sm font-semibold text-waiting">
        <AppIcon name="alert" :size="16" />{{ t('drive.load.changed') }}
      </span>
    </span>
  </button>
</template>
