<script lang="ts">
type View = 'products' | 'favorites'

// Each tab is its own screen, so a tap rebuilds the switch. The one that was tapped
// leaves its place here, and the one that replaces it slides from there.
let leftFrom: View | undefined
// On a desk: the chosen at 500, the other at 400, the switch 44 points high (owner, 2026-12-12).
const deskSegment = 'desk:min-h-9 desk:text-sm'
</script>

<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import PillTrack from '@/shared/PillTrack.vue'
import { pillActive, pillIdle, pillSegment } from '@/shared/pillTrack'

/**
 * The two tabs at the top of ordering (owner, 2026-12-11): Products, and Favorites with a count of
 * those ready to send. Two links styled as one control.
 */
const props = defineProps<{ current: View; ready: number }>()

const { t } = useI18n()

/** Where the pill is: for a moment after a tap, still the tab that was left. */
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
    <PillTrack ref="track" :second="at === 'favorites'">
      <RouterLink
        :to="{ name: 'order-usual' }"
        :class="[pillSegment, at === 'products' ? [pillActive, 'desk:font-medium'] : [pillIdle, 'desk:font-normal'], deskSegment]"
        :aria-current="current === 'products' ? 'page' : undefined"
        replace
        @click="leave"
      >
        {{ t('order.productsTab') }}
      </RouterLink>
      <RouterLink
        :to="{ name: 'order-favorites' }"
        :class="[pillSegment, at === 'favorites' ? [pillActive, 'desk:font-medium'] : [pillIdle, 'desk:font-normal'], deskSegment]"
        :aria-current="current === 'favorites' ? 'page' : undefined"
        replace
        @click="leave"
      >
        <span class="flex items-center justify-center gap-1.5">
          <AppIcon name="bookmark" :size="17" filled />
          <!-- On a desk, where favorites, scheduled and automatic orders share the screen, its name is Saved Orders; a phone keeps the short word. -->
          <span class="desk:hidden">{{ t('favorites.heading') }}</span>
          <span class="hidden desk:inline">{{ t('favorites.desk.tab') }}</span>
          <template v-if="ready > 0">
            <!-- On the pill it turns over, so it never sinks into it. -->
            <span aria-hidden="true" class="tabular min-w-5 rounded-full px-1.5 text-xs leading-5 font-semibold" :class="at === 'favorites' ? 'bg-on-brand text-brand-text' : 'bg-brand text-on-brand'">{{ ready }}</span>
            <span class="sr-only">{{ t('favorites.readyCount', ready) }}</span>
          </template>
        </span>
      </RouterLink>
    </PillTrack>
  </nav>
</template>
