<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { Account } from './account'

/** The way out, as a row of a menu. With orders not sent on the device, it says they go and asks first. */
const props = defineProps<{ account: Account }>()

const { t } = useI18n()
const asking = ref(false)
const leaving = ref(false)

async function signOut() {
  leaving.value = true
  try {
    await props.account.signOut()
  } finally {
    leaving.value = false
    asking.value = false
  }
}

function press() {
  if (props.account.unsent.value > 0) asking.value = true
  else void signOut()
}
</script>

<template>
  <div>
    <div v-if="asking" class="flex flex-col gap-2 px-3 py-2" role="alert">
      <p class="font-semibold">{{ t('session.unsentErased', account.unsent.value) }}</p>
      <button
        type="button"
        class="raised pressable min-h-12 rounded-lg border border-problem px-4 font-semibold text-problem active:bg-problem-tint disabled:opacity-60"
        :disabled="leaving"
        @click="signOut"
      >
        {{ t('session.eraseAndSignOut') }}
      </button>
      <button type="button" class="raised pressable min-h-12 rounded-lg border border-key-edge bg-key px-4 active:bg-tap" :disabled="leaving" @click="asking = false">
        {{ t('session.stay') }}
      </button>
    </div>
    <button
      v-else
      type="button"
      class="pressable flex min-h-12 w-full items-center rounded-lg px-3 text-left active:bg-tap disabled:opacity-60"
      :disabled="leaving"
      @click="press"
    >
      {{ t('session.signOut') }}
    </button>
  </div>
</template>
