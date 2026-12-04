<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { useBottomChrome } from './bottomChrome'
import { useToolbarWords } from './toolbarWords'

/**
 * A screen's tools at the bottom of a phone, under the thumb: the buttons the top bar would hold
 * (search, filters, export), then the bell and the person. Spread evenly, clear of the home
 * indicator, in the bottom toolbar's colors (the page's own, or the top bar's where the business chose). It tells the page its height, so notices float above it.
 * For a list's tools, never its main action: that is the action bar's.
 */
const props = defineProps<{
  /** Inside the action bar, under its buttons: that bar sticks and tells the page its height. */
  embedded?: boolean
}>()
const bar = useTemplateRef('bar')
if (!props.embedded) useBottomChrome(bar)
// The words under the icons, while they all fit.
const row = useTemplateRef('row')
useToolbarWords(row)
const { t } = useI18n()
</script>

<template>
  <div
    ref="bar"
    role="group"
    :aria-label="t('common.tools')"
    class="ui-bottom-toolbar border-t border-line pb-[env(safe-area-inset-bottom,0px)] hc:border-t-2 hc:border-ink"
    :class="embedded ? '' : 'sticky inset-x-0 bottom-0 z-20'"
  >
    <div ref="row" class="mx-auto flex min-h-14 max-w-2xl items-center justify-around px-2">
      <slot />
    </div>
  </div>
</template>
