<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>

<template>
  <section class="mx-auto max-w-xl px-4 py-16 text-center">
    <h1 class="text-xl font-semibold">{{ t('notFound.title') }}</h1>
    <RouterLink class="mt-4 inline-block text-brand-text underline" :to="{ name: 'start' }">
      {{ t('notFound.back') }}
    </RouterLink>
  </section>
</template>
