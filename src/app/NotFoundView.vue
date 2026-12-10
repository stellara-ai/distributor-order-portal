<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'

import { onUnknownPage } from '@/shared/appUpdate'

const { t } = useI18n()
// A link to a page newer than this copy of the app lands here: a newer version, if there is one, takes over.
onMounted(() => (onUnknownPage.value = true))
onBeforeUnmount(() => (onUnknownPage.value = false))
</script>

<template>
  <section class="mx-auto max-w-xl px-4 py-16 text-center">
    <h1 class="text-xl font-semibold">{{ t('notFound.title') }}</h1>
    <RouterLink class="mt-4 inline-block text-secondary-text underline" to="/">
      {{ t('notFound.back') }}
    </RouterLink>
  </section>
</template>
