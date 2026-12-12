<script setup lang="ts">
defineProps<{ name: string }>()
</script>

<template>
  <div class="border-b border-line bg-well px-4 py-3 max-sm:px-2.5 max-sm:py-0.5 desk:rounded-md desk:border-b-0 desk:px-3 desk:py-2">
    <h2 class="text-sm font-semibold text-muted desk:text-[0.8125rem] desk:font-medium hc:font-semibold">{{ name }}</h2>
  </div>
</template>
