<script setup lang="ts">
import AppIcon from '@/shared/AppIcon.vue'
</script>

<template>
  <!-- The chosen tile's mark on a desk, so the choice is never said by color alone; a screen reader hears it as checked. -->
  <span class="absolute top-1.5 right-1.5 hidden size-4 place-items-center rounded-full bg-brand-text text-ground desk:grid" aria-hidden="true">
    <AppIcon name="check" :size="11" />
  </span>
</template>
