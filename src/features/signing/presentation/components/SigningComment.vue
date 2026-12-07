<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { COMMENT_MAX } from '@core/signing'

/** Anything else to say with a signature, or with a delivery marked: printed on the signed copy. Optional, always there. */
const comment = defineModel<string>({ required: true })
defineProps<{ disabled?: boolean }>()
const { t } = useI18n()
</script>

<template>
  <label class="block">
    <span class="quiet-label">{{ t('signing.comment') }}</span>
    <textarea v-model="comment" :maxlength="COMMENT_MAX" rows="2" class="mt-1 block w-full ui-field px-3 py-2.5 text-base" :disabled="disabled" />
  </label>
</template>
