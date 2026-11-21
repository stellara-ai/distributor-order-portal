<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>

<template>
  <section class="mx-auto max-w-xl px-4 py-16 text-center">
    <h1 class="text-2xl font-semibold text-brand-text">{{ t('app.name') }}</h1>
    <p class="mt-2 text-slate-600">{{ t('app.tagline') }}</p>
  </section>
</template>
