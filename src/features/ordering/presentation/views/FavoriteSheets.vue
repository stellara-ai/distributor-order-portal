<script setup lang="ts">
import SaveFavoriteSheet from '../components/SaveFavoriteSheet.vue'
import UpdateFavoriteSheet from '../components/UpdateFavoriteSheet.vue'
import type { useSaveFavorite } from './useSaveFavorite'

/** The order in hand kept as a new favorite, or, asked first, the favorite it came from updated with it. */
const props = defineProps<{ favorites: ReturnType<typeof useSaveFavorite> }>()
// The two sheets the favorites open: refs that never change, so taken from the prop once.
const { sheet, confirmUpdate } = props.favorites
</script>

<template>
  <SaveFavoriteSheet ref="sheet" :product-count="favorites.lines.value.length" :saving="favorites.write.isPending.value" :failed="favorites.failed.value" @save="favorites.save" />
  <UpdateFavoriteSheet
    v-if="favorites.from.value"
    ref="confirmUpdate"
    :name="favorites.from.value.name"
    :kind="favorites.schedule.value?.kind"
    :next="favorites.schedule.value?.next"
    v-bind="favorites.changes.value"
    :saving="favorites.write.isPending.value"
    :failed="favorites.updateFailed.value"
    @confirm="favorites.update"
  />
</template>
