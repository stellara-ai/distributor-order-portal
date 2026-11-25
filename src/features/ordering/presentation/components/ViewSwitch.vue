<script lang="ts">
type View = 'usual' | 'all'

// Each list is its own screen, so a tap rebuilds the switch. The one that was tapped
// leaves its place here, and the one that replaces it slides from there.
let leftFrom: View | undefined
</script>

<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

/** Moves between the usual list and every product. Two links styled as one control. */
const props = defineProps<{ current: View }>()

const { t } = useI18n()

/** Where the pill is: for a moment after a tap, still the list that was left. */
const at = ref<View>(leftFrom ?? props.current)
leftFrom = undefined
const pill = useTemplateRef<HTMLElement>('pill')

onMounted(() => {
  if (at.value === props.current) return
  // Reading its place makes the browser start from it.
  pill.value?.getBoundingClientRect()
  at.value = props.current
})

/** A keyboard's click has no count, and moves the pill at once. */
function leave(event: MouseEvent) {
  leftFrom = event.detail > 0 ? props.current : undefined
}

const segment =
  'pressable relative flex min-h-11 items-center justify-center rounded-lg px-1.5 text-[0.9375rem] sm:px-3 font-semibold text-center leading-tight'
const active = 'text-on-brand'
const idle = 'text-muted hover:text-ink'
</script>

<template>
  <nav class="ui-segmented relative grid grid-cols-2 gap-1 rounded-lg p-1" :aria-label="t('order.views')">
    <!-- The pill: half the track less its padding and the gap, moved by its own width and the gap. -->
    <span
      ref="pill"
      aria-hidden="true"
      class="absolute inset-y-1 left-1 w-[calc(50%-0.375rem)] rounded-lg bg-brand shadow-chosen [transition:translate_320ms_ease-out]"
      :class="at === 'all' ? 'translate-x-[calc(100%+0.25rem)]' : 'translate-x-0'"
    />
    <RouterLink
      :to="{ name: 'order-usual' }"
      :class="[segment, at === 'usual' ? active : idle]"
      :aria-current="current === 'usual' ? 'page' : undefined"
      replace
      @click="leave"
    >
      {{ t('order.usualTitle') }}
    </RouterLink>
    <RouterLink
      :to="{ name: 'order-catalog' }"
      :class="[segment, at === 'all' ? active : idle]"
      :aria-current="current === 'all' ? 'page' : undefined"
      replace
      @click="leave"
    >
      {{ t('order.catalogTitle') }}
    </RouterLink>
  </nav>
</template>
