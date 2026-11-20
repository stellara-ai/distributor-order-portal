<script setup lang="ts">
import { watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'

const { t, locale } = useI18n()

// The page title and language follow the chosen language.
watchEffect(() => {
  document.title = t('app.name')
  document.documentElement.lang = locale.value
})
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-slate-50 text-slate-900">
    <main class="mx-auto w-full max-w-xl flex-1 px-4 py-6">
      <RouterView />
    </main>
  </div>
</template>
