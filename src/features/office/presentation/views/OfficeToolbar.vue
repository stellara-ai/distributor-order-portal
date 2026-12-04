<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import AppIcon from '@/shared/AppIcon.vue'
import BottomToolbar from '@/shared/BottomToolbar.vue'
import OfficePerson from './OfficePerson.vue'

/**
 * An office screen's bottom toolbar on a phone: back first, the screen's tools (the slot), then the
 * bell and the person. Under the action bar where the screen has one (`embedded`), else on its own.
 */
defineProps<{ back?: RouteLocationRaw; embedded?: boolean }>()

const { t } = useI18n()
const backLink = 'pressable flex size-11 shrink-0 items-center justify-center rounded-lg ui-bar-button'
</script>

<template>
  <BottomToolbar :embedded="embedded">
    <RouterLink v-if="back" :to="back" :class="backLink" :aria-label="t('office.back')" :data-word="t('barWords.back')">
      <AppIcon name="chevron-left" />
    </RouterLink>
    <slot />
    <OfficePerson />
  </BottomToolbar>
</template>
