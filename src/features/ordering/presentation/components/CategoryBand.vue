<script setup lang="ts">
defineProps<{ name: string }>()
</script>

<template>
  <h2 class="bg-brand-tint px-4 py-1.5 text-xs font-bold tracking-wide text-ink uppercase desk:px-3">
    {{ name }}
  </h2>
</template>
