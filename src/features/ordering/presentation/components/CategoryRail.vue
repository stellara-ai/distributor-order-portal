<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/**
 * The categories down the side of a wide screen, in place of the chips: the same choice, kept in the address.
 * The chosen one has the one look of a chosen row; tapping it again shows all.
 */
defineProps<{
  categories: { id: string; name: string }[]
  chosen?: string
}>()
const emit = defineEmits<{ choose: [id: string | undefined] }>()
const { t } = useI18n()
const row = 'ui-row pressable flex min-h-10 w-full items-center rounded-md px-3 py-2 text-left text-sm leading-snug break-words transition-colors duration-150 ease-out hover:bg-well active:bg-tap motion-reduce:transition-none'
</script>

<template>
  <!-- As Saved orders' side (owner, 2026-12-12): a heading, then the categories; only they scroll. The heading at 18 px so "Pedidos guardados" fits on one line in the side (owner, 2026-12-12). -->
  <nav class="flex min-h-0 flex-col" :aria-label="t('order.filterLabel')">
    <h2 class="mb-3 shrink-0 px-3 text-[1.125rem] leading-tight font-strong tracking-[-0.015em]">{{ t('order.categoriesHeading') }}</h2>
    <ul class="-mx-1 min-h-0 space-y-0.5 overflow-y-auto overscroll-contain px-1">
      <li>
        <button type="button" :class="[row, chosen === undefined ? 'ui-chosen font-medium hc:font-semibold' : '']" :aria-pressed="chosen === undefined" @click="emit('choose', undefined)">
          {{ t('order.filterAll') }}
        </button>
      </li>
      <li v-for="category in categories" :key="category.id">
        <button
          type="button"
          :class="[row, chosen === category.id ? 'ui-chosen font-medium hc:font-semibold' : '']"
          :aria-pressed="chosen === category.id"
          @click="emit('choose', chosen === category.id ? undefined : category.id)"
        >
          {{ category.name }}
        </button>
      </li>
    </ul>
  </nav>
</template>
