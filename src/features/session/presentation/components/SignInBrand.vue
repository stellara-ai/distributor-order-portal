<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/**
 * The top of the ways in: the wordmark of the business whose address the page is opened at (else its
 * name), Stellara's logo at an address that is no business's (`null`), and nothing while that is
 * unknown, so no one sees the wrong brand.
 */
defineProps<{ name: string | null | undefined; wordmark?: string | undefined }>()

const { t } = useI18n()
</script>

<template>
  <div class="mb-6 flex min-h-12 items-center justify-center">
    <template v-if="name">
      <img v-if="wordmark" :src="wordmark" :alt="name" class="h-12 w-auto max-w-64 object-contain" />
      <p v-else class="text-center text-2xl leading-tight font-bold text-brand-text [overflow-wrap:anywhere]">{{ name }}</p>
    </template>
    <template v-else-if="name === null">
      <img src="/brand-default/logo-light.png" :alt="t('signIn.brand')" class="h-10 w-auto dark:hidden" width="1200" height="324" />
      <img src="/brand-default/logo-dark.png" :alt="t('signIn.brand')" class="hidden h-10 w-auto dark:block" width="1200" height="324" />
    </template>
  </div>
</template>
