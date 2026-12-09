<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/**
 * Narrows a product list to one category, or shows them all. The chosen chip takes the brand color, as the switch above does;
 * tapping it again shows all. A row that scrolls sideways, so a long list of categories never
 * takes more than one line.
 */
defineProps<{
  categories: { id: string; name: string }[]
  chosen?: string
}>()
const emit = defineEmits<{ choose: [id: string | undefined] }>()

const { t } = useI18n()

const look = (on: boolean) => (on ? 'border-brand bg-brand text-on-brand' : 'border-key-edge bg-key text-ink active:bg-tap')
</script>

<template>
  <nav :aria-label="t('order.filterLabel')">
    <ul class="scroll-fade-x flex gap-2 overflow-x-auto overscroll-x-contain px-4 pb-3 [scrollbar-width:none] desk:px-0 [&::-webkit-scrollbar]:hidden">
      <li class="shrink-0">
        <button
          type="button"
          class="pressable h-11 rounded-lg border px-4 text-sm font-semibold whitespace-nowrap"
          :class="look(chosen === undefined)"
          :aria-pressed="chosen === undefined"
          @click="emit('choose', undefined)"
        >
          {{ t('order.filterAll') }}
        </button>
      </li>
      <li v-for="category in categories" :key="category.id" class="shrink-0">
        <button
          type="button"
          class="pressable h-11 max-w-72 overflow-hidden rounded-lg border px-4 text-sm font-semibold text-ellipsis whitespace-nowrap"
          :class="look(chosen === category.id)"
          :aria-pressed="chosen === category.id"
          :title="category.name"
          @click="emit('choose', chosen === category.id ? undefined : category.id)"
        >
          {{ category.name }}
        </button>
      </li>
    </ul>
  </nav>
</template>
