<script setup lang="ts">
import { computed, ref } from 'vue'

import type { BusinessBrand } from './brand'
import { usePreferencesStore } from './preferences'

/**
 * The business's logo for a top bar: the symbol on phones, the full word mark
 * from tablet width, and the versions for dark backgrounds in dark appearance.
 * A missing or broken logo shows nothing, never a broken-image icon.
 */
const props = defineProps<{ logo?: BusinessBrand['logo'] }>()

const preferences = usePreferencesStore()
const failed = ref(false)

const shown = computed(() => {
  const source = props.logo
  if (failed.value || !source) return undefined
  const dark = preferences.theme === 'dark'
  return {
    symbol: (dark && source.symbolDark) || source.symbol,
    wordmark: (dark && source.wordmarkDark) || source.wordmark,
  }
})
</script>

<template>
  <template v-if="shown">
    <img
      :src="shown.symbol"
      alt=""
      width="36"
      height="36"
      class="ml-1 size-9 shrink-0 object-contain md:hidden"
      @error="failed = true"
    />
    <img
      :src="shown.wordmark"
      alt=""
      width="132"
      height="45"
      class="ml-1 hidden h-10 w-auto shrink-0 object-contain md:block lg:ml-0"
      @error="failed = true"
    />
  </template>
</template>
