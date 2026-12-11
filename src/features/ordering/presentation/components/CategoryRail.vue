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
const row = 'ui-row pressable flex min-h-11 w-full items-center px-4 py-2 text-left text-sm leading-snug break-words active:bg-tap'
</script>

<template>
  <nav :aria-label="t('order.filterLabel')" class="sticky top-[calc(var(--top-bar-height,0px)+1rem)]">
    <ul class="ui-card divide-y divide-line overflow-hidden rounded-lg py-1">
      <li>
        <button type="button" :class="[row, chosen === undefined ? 'ui-chosen font-semibold' : '']" :aria-pressed="chosen === undefined" @click="emit('choose', undefined)">
          {{ t('order.filterAll') }}
        </button>
      </li>
      <li v-for="category in categories" :key="category.id">
        <button
          type="button"
          :class="[row, chosen === category.id ? 'ui-chosen font-semibold' : '']"
          :aria-pressed="chosen === category.id"
          @click="emit('choose', chosen === category.id ? undefined : category.id)"
        >
          {{ category.name }}
        </button>
      </li>
    </ul>
  </nav>
</template>
