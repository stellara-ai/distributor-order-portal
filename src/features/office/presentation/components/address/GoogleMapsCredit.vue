<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/**
 * Google's credit beside its results shown without a map, in the text form its terms allow:
 * "Google Maps", never translated or wrapped, in Google's gray (white on a dark screen), 400 weight.
 */
const { t } = useI18n()
</script>

<template>
  <span translate="no" class="text-[0.8125rem] font-normal tracking-normal whitespace-nowrap text-[#5e5e5e] dark:text-white">{{ t('address.googleMaps') }}</span>
</template>
