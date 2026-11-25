<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { type RouteLocationRaw, useRouter } from 'vue-router'

import AppIcon from '@/shared/AppIcon.vue'
import { useConnection } from '@/shared/connection'
import { randomId } from '@/shared/deviceStorage'
import { usePageTitle } from '@/shared/pageTitle'
import { useAddPhoto, useSignableInvoiceQuery } from '../../data/queries'
import { SigningError, type SigningProblem } from '../../model'
import { smallPhoto } from './photo'

/** A photo of the signed paper, forgotten when the order was marked delivered. It is added once and never replaced. */
const props = defineProps<{ reference: string }>()

const { t } = useI18n()
const router = useRouter()
const online = useConnection()
const invoice = useSignableInvoiceQuery(props.reference, 'staff')
const add = useAddPhoto()
const photo = ref<string>()
const unreadable = ref(false)
const problem = ref<SigningProblem>()
const submitKey = randomId()
usePageTitle(() => t('signing.addPhoto'))

const home = computed<RouteLocationRaw>(() => ({ name: 'office-order', params: { reference: props.reference } }))

async function take(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  unreadable.value = false
  try {
    photo.value = file ? await smallPhoto(file) : undefined
  } catch (error) {
    console.error('Reading the photo failed', error)
    unreadable.value = true
  }
}

async function save() {
  const locationId = invoice.data.value?.locationId
  if (!locationId || !photo.value || add.isPending.value) return
  problem.value = undefined
  try {
    await add.mutateAsync({ reference: props.reference, locationId, submitKey, photo: photo.value })
    await router.replace(home.value)
  } catch (error) {
    problem.value = error instanceof SigningError ? error.problem : 'failed'
  }
}

const problemText = computed(() => {
  if (problem.value === 'offline') return t('signing.photoOffline')
  return problem.value === 'closed' ? t('signing.closed') : t('signing.failed')
})
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-ground text-ink">
    <header class="flex items-center gap-1 bg-bar px-2 pt-[env(safe-area-inset-top,0px)] text-on-bar hc:border-b hc:border-bar-edge">
      <RouterLink :to="home" class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press" :aria-label="t('order.back')"><AppIcon name="chevron-left" /></RouterLink>
      <h1 class="min-w-0 flex-1 truncate py-3 text-lg font-bold">{{ t('signing.addPhoto') }}</h1>
    </header>
    <main class="mx-auto w-full max-w-2xl flex-1 space-y-4 px-4 pt-5 pb-[calc(2rem+env(safe-area-inset-bottom,0px))]">
      <p class="text-xl font-semibold [overflow-wrap:anywhere]">{{ invoice.data.value?.locationName }}</p>
      <label class="pressable flex min-h-14 w-full cursor-pointer items-center justify-center rounded-lg border border-key-edge bg-key px-4 active:bg-tap">
        <input type="file" accept="image/*" capture="environment" class="sr-only" @change="take" />
        <span>{{ photo ? t('signing.photoTaken') : t('signing.photo') }}</span>
      </label>
      <img v-if="photo" :src="`data:image/jpeg;base64,${photo}`" :alt="t('signing.photo')" class="max-h-96 w-full rounded-lg object-contain" />
      <p v-if="unreadable" class="font-semibold text-problem" role="alert">{{ t('signing.photoFailed') }}</p>
      <p class="text-muted">{{ t('signing.markLocked') }}</p>
      <p v-if="problem" class="font-semibold text-problem" role="alert">{{ problemText }}</p>
      <button type="button" class="pressable min-h-14 w-full rounded-lg bg-brand px-5 text-lg text-on-brand active:bg-brand-press disabled:bg-well disabled:text-faint hc:font-semibold" :disabled="!online || !photo || !invoice.data.value || add.isPending.value" :aria-busy="add.isPending.value" @click="save">
        {{ add.isPending.value ? t('signing.saving') : t('signing.save') }}
      </button>
    </main>
  </div>
</template>
