<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { useBottomChrome } from './bottomChrome'

/**
 * A screen's tools at the bottom of a phone, under the thumb: the buttons the top bar would hold
 * (search, filters, export), then the bell and the person. Spread evenly, clear of the home
 * indicator, in the bar's own colors. It tells the page its height, so notices float above it.
 * For a list's tools, never its main action: that is the action bar's.
 */
const bar = useTemplateRef('bar')
useBottomChrome(bar)
const { t } = useI18n()
</script>

<template>
  <div
    ref="bar"
    role="group"
    :aria-label="t('common.tools')"
    class="sticky inset-x-0 bottom-0 z-20 border-t border-line bg-bar pb-[env(safe-area-inset-bottom,0px)] text-on-bar hc:border-t-2 hc:border-bar-edge"
  >
    <div class="mx-auto flex min-h-14 max-w-2xl items-center justify-around px-2">
      <slot />
    </div>
  </div>
</template>
