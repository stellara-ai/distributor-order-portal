<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/** Moves between the usual list and every product. Two links styled as one control. */
defineProps<{ current: 'usual' | 'all' }>()

const { t } = useI18n()

const segment =
  'pressable flex min-h-11 flex-1 items-center justify-center rounded-lg px-1.5 text-[0.9375rem] sm:px-3 font-semibold text-center leading-tight'
const active = 'bg-ground text-ink shadow-[0_1px_3px_rgb(0_0_0/0.12)]'
const idle = 'text-muted active:bg-line'
</script>

<template>
  <nav class="flex gap-1 rounded-xl bg-well p-1" :aria-label="t('order.views')">
    <RouterLink
      :to="{ name: 'order-usual' }"
      :class="[segment, current === 'usual' ? active : idle]"
      :aria-current="current === 'usual' ? 'page' : undefined"
      replace
    >
      {{ t('order.usualTitle') }}
    </RouterLink>
    <RouterLink
      :to="{ name: 'order-catalog' }"
      :class="[segment, current === 'all' ? active : idle]"
      :aria-current="current === 'all' ? 'page' : undefined"
      replace
    >
      {{ t('order.catalogTitle') }}
    </RouterLink>
  </nav>
</template>
