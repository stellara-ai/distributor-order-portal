<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/** Clears a brand setting the business has made, so Stellara's default applies again. */
defineProps<{ busy?: boolean }>()
const emit = defineEmits<{ clear: [] }>()
const { t } = useI18n()
</script>

<template>
  <button type="button" class="pressable min-h-11 rounded-lg px-3 font-semibold text-secondary-text active:bg-tap disabled:opacity-60" :disabled="busy" @click="emit('clear')">
    {{ t('businessSettings.brand.useDefault') }}
  </button>
</template>
