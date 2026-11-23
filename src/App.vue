<script setup lang="ts">
import { watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'

import { usePreferencesStore } from './shared/preferences'

const { t, locale } = useI18n()

// Applies the language saved on this device before the first screen draws.
usePreferencesStore()

// The page title and language follow the chosen language.
watchEffect(() => {
  document.title = t('app.name')
  document.documentElement.lang = locale.value
})
</script>

<template>
  <RouterView />
</template>
