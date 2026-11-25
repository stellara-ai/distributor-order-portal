<script lang="ts">
type View = 'usual' | 'all'

// Each list is its own screen, so a tap rebuilds the switch. The one that was tapped
// leaves its place here, and the one that replaces it slides from there.
let leftFrom: View | undefined
</script>

<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import PillTrack from '@/shared/PillTrack.vue'
import { pillActive, pillIdle, pillSegment } from '@/shared/pillTrack'

/** Moves between the usual list and every product. Two links styled as one control. */
const props = defineProps<{ current: View }>()

const { t } = useI18n()

/** Where the pill is: for a moment after a tap, still the list that was left. */
const at = ref<View>(leftFrom ?? props.current)
leftFrom = undefined
const track = useTemplateRef('track')

onMounted(() => {
  if (at.value === props.current) return
  track.value?.settle()
  at.value = props.current
})

/** A keyboard's click has no count, and moves the pill at once. */
function leave(event: MouseEvent) {
  leftFrom = event.detail > 0 ? props.current : undefined
}
</script>

<template>
  <nav :aria-label="t('order.views')">
    <PillTrack ref="track" :second="at === 'all'">
      <RouterLink
        :to="{ name: 'order-usual' }"
        :class="[pillSegment, at === 'usual' ? pillActive : pillIdle]"
        :aria-current="current === 'usual' ? 'page' : undefined"
        replace
        @click="leave"
      >
        {{ t('order.usualTitle') }}
      </RouterLink>
      <RouterLink
        :to="{ name: 'order-catalog' }"
        :class="[pillSegment, at === 'all' ? pillActive : pillIdle]"
        :aria-current="current === 'all' ? 'page' : undefined"
        replace
        @click="leave"
      >
        {{ t('order.catalogTitle') }}
      </RouterLink>
    </PillTrack>
  </nav>
</template>
