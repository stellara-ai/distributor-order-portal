<script setup lang="ts">
/**
 * Two related groups side by side in a wide dialog (what is set and what it holds, settings and their
 * history), in equal columns with a thin line between; one under the other once the dialog is too narrow
 * for both, measured by its own width, never the screen's. `ratio` weights the first column against the
 * second where they are not alike. Only the layout: the dialog's glass, corners and colors stay the business's.
 */
const { ratio = '1fr_1fr' } = defineProps<{ ratio?: '1fr_1fr' | '5fr_4fr' | '4fr_5fr' }>()
const columns = { '1fr_1fr': '@[44rem]/columns:grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)]', '5fr_4fr': '@[44rem]/columns:grid-cols-[minmax(0,5fr)_1px_minmax(0,4fr)]', '4fr_5fr': '@[44rem]/columns:grid-cols-[minmax(0,4fr)_1px_minmax(0,5fr)]' }
</script>

<template>
  <div class="@container/columns">
    <div class="grid grid-cols-1 gap-6 @[44rem]/columns:gap-x-7" :class="columns[ratio]">
      <div class="flex min-w-0 flex-col gap-6"><slot name="start" /></div>
      <span class="hidden w-px bg-line @[44rem]/columns:block" aria-hidden="true" />
      <div class="flex min-w-0 flex-col gap-6"><slot name="end" /></div>
    </div>
  </div>
</template>
