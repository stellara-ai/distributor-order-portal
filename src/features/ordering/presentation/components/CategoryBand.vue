<script setup lang="ts">
defineProps<{ name: string }>()
</script>

<template>
  <div class="border-b border-line bg-well px-4 py-3 max-sm:px-2.5 max-sm:py-0.5">
    <h2 class="text-sm font-semibold text-muted">{{ name }}</h2>
  </div>
</template>
