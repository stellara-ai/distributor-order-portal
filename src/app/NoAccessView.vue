<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { usePermissionWords } from '@/shared/permissionWords'

import { refused } from './noAccess'

/**
 * A screen the person's role does not open, at the address they asked for: which permission it
 * lacks, by the name Business → Roles gives it, and who can add it. Reloading once it is added opens the screen.
 */
const { t } = useI18n()
const router = useRouter()
const words = usePermissionWords()

const why = computed(() => {
  const missing = refused.value
  if (missing.length === 0) return t('noAccess.unknown')
  return missing.length === 1 ? t('noAccess.one', { permission: words.label(missing[0]!) }) : t('noAccess.many', { permissions: words.anyOf(missing) })
})

function back() {
  if (typeof window.history.state?.back === 'string') router.back()
  else void router.replace('/')
}
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 px-6 py-16 text-center">
    <h1 class="text-xl font-semibold">{{ t('noAccess.title') }}</h1>
    <p>{{ why }}</p>
    <p class="text-sm text-muted">{{ t('noAccess.ask') }}</p>
    <button type="button" class="raised pressable mx-auto mt-4 min-h-12 rounded-lg border border-key-edge bg-key px-6 font-semibold active:bg-tap" @click="back">
      {{ t('barWords.back') }}
    </button>
  </section>
</template>
