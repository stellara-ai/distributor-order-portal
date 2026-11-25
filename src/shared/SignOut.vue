<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { Account } from './account'

/** Who is signed in and the way out. With orders not sent on the device, it says they go and asks first. */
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
    <p class="text-sm text-muted [overflow-wrap:anywhere]">{{ account.email.value }}</p>
    <div v-if="asking" class="mt-2 flex flex-col gap-2" role="alert">
      <p class="font-semibold">{{ t('session.unsentErased', account.unsent.value) }}</p>
      <button
        type="button"
        class="pressable min-h-12 rounded-lg border border-problem px-4 font-semibold text-problem active:bg-problem-tint disabled:opacity-60"
        :disabled="leaving"
        @click="signOut"
      >
        {{ t('session.eraseAndSignOut') }}
      </button>
      <button type="button" class="pressable min-h-12 rounded-lg border border-key-edge bg-key px-4 active:bg-tap" :disabled="leaving" @click="asking = false">
        {{ t('session.stay') }}
      </button>
    </div>
    <button
      v-else
      type="button"
      class="pressable mt-2 min-h-12 w-full rounded-lg border border-key-edge bg-key px-4 active:bg-tap disabled:opacity-60"
      :disabled="leaving"
      @click="press"
    >
      {{ t('session.signOut') }}
    </button>
  </div>
</template>
