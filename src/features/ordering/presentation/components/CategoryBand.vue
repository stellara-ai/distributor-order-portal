<script setup lang="ts">
defineProps<{ name: string }>()
</script>

<template>
  <h2 class="quiet-label px-4 pt-2.5 pb-1 font-semibold hc:bg-brand-tint hc:py-1.5 hc:text-ink desk:px-3">
    {{ name }}
  </h2>
</template>
