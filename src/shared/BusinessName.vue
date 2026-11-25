<script setup lang="ts">
/** The business's name, leading the bar on a desk. Nothing until its brand has loaded. */
defineProps<{ name: string | undefined }>()
</script>

<template>
  <p v-if="name" class="truncate text-lg leading-none font-bold">{{ name }}</p>
</template>
