<script setup lang="ts">
/**
 * The one place notices float: just above whatever bar is at the bottom of the screen (its height is
 * `--bottom-chrome`), or above the phone's home indicator when there is none; on a desk, at the
 * bottom left. Notices come here with `<Teleport defer to="#notice-host">`: Undo, Saved, Sent and the
 * new version, never an error, which is said beside what failed.
 */
</script>

<template>
  <div
    id="notice-host"
    class="pointer-events-none fixed inset-x-4 z-40 mx-auto flex max-w-2xl flex-col gap-2 desk:right-auto desk:left-6 desk:mx-0 desk:w-[26rem]"
    :style="{ bottom: 'calc(max(var(--bottom-chrome, 0px), env(safe-area-inset-bottom, 0px)) + 0.75rem)' }"
  />
</template>
