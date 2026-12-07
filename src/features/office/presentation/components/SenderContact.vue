<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { howToReach, type ReachBy } from '@core/contacts'
import { formatPhone } from '@core/phone'

import AppIcon from '@/shared/AppIcon.vue'
import FoldPanel from '@/shared/FoldPanel.vue'
import SheetDialog from '@/shared/SheetDialog.vue'
import { useDesk } from '@/shared/useDesk'
import type { OfficeOrder } from '../../model'

/**
 * Who sent it, "María López", where the name opens how to reach her: on a phone, a
 * sheet with Call and Email under the thumb; on a desk, a small card under the
 * line with the number and address written out to read or copy, since a desk
 * computer seldom places calls. Where she has no phone or email of her own, her
 * location's is offered, and the card says whose it is. When it was sent is in the order's history,
 * at its foot, with every other step.
 */
const props = defineProps<{ order: OfficeOrder }>()

const { t } = useI18n()
const desk = useDesk()
const cardId = useId()

const person = computed(() => props.order.placedBy)
const reach = computed(() => howToReach(props.order.placedBy, props.order.location))
const reachable = computed(() => reach.value.phone !== undefined || reach.value.email !== undefined)

const cardOpen = ref(false)
const sheet = useTemplateRef('sheet')
const card = useTemplateRef('card')
const copied = ref<'phone' | 'email'>()
const problem = ref<string>()
let copiedTimer: ReturnType<typeof setTimeout> | undefined

// Another order, another person: the card closes.
watch(
  () => props.order.reference,
  () => {
    cardOpen.value = false
    sheet.value?.close()
  },
)

function openContact() {
  problem.value = undefined
  if (desk.value) cardOpen.value = !cardOpen.value
  else sheet.value?.open()
}

/** From the notice on a late order: opens it, and takes the keyboard there. */
async function open() {
  if (!desk.value || !cardOpen.value) openContact()
  await nextTick()
  card.value?.scrollIntoView({ block: 'nearest' })
  card.value?.querySelector<HTMLElement>('a')?.focus()
}
defineExpose({ open })

function whose(kind: 'phone' | 'email', by: ReachBy): string | undefined {
  if (!by.fromLocation) return undefined
  const location = props.order.location.name
  return kind === 'phone' ? t('office.contact.locationPhone', { location }) : t('office.contact.locationEmail', { location })
}

async function copy(kind: 'phone' | 'email', value: string) {
  problem.value = undefined
  try {
    await navigator.clipboard.writeText(kind === 'phone' ? formatPhone(value) : value)
    copied.value = kind
    clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => (copied.value = undefined), 2000)
  } catch (error) {
    console.error('Copying a contact failed', error)
    problem.value = t('office.contact.copyFailed')
  }
}

const copyClass =
  'pressable h-11 shrink-0 rounded-lg border border-key-edge bg-key px-3 text-sm font-semibold hover:bg-tap active:bg-tap'
</script>

<template>
  <div>
    <!-- Just the name, marked by a person: who sent it goes without saying, and the mark says it can be pressed. -->
    <p class="flex items-baseline text-sm">
      <button
        v-if="reachable"
        type="button"
        class="-my-3 inline-flex min-w-0 items-center gap-1.5 py-3 text-left font-semibold text-secondary-text underline-offset-4 [overflow-wrap:anywhere] hover:underline hc:underline hc:decoration-dotted"
        :aria-label="t('office.contact.open', { name: person.name })"
        :aria-expanded="desk ? cardOpen : undefined"
        :aria-controls="desk ? cardId : undefined"
        :aria-haspopup="desk ? undefined : 'dialog'"
        @click="openContact"
      >
        <AppIcon name="person" :size="16" />
        <span class="min-w-0">{{ person.name }}</span>
      </button>
      <span v-else class="inline-flex min-w-0 items-center gap-1.5 font-semibold text-ink [overflow-wrap:anywhere]">
        <AppIcon name="person" :size="16" class="text-muted" />
        <span class="min-w-0">{{ person.name }}</span>
      </span>
    </p>

    <!-- Desk: the number and address written out, to read, copy, or open in the computer's own apps. -->
    <FoldPanel v-if="desk" :open="cardOpen">
    <div
      :id="cardId"
      ref="card"
      role="group"
      :aria-label="t('office.contact.open', { name: person.name })"
      class="mt-2 space-y-2.5 rounded-lg border border-line p-3"
      @keydown.esc.stop="cardOpen = false"
    >
      <div v-if="reach.phone" class="flex items-center gap-3">
        <AppIcon name="phone" :size="18" class="text-muted" />
        <span class="min-w-0 flex-1">
          <a :href="`tel:${reach.phone.value}`" class="tabular font-semibold hover:underline">{{ formatPhone(reach.phone.value) }}</a>
          <span v-if="whose('phone', reach.phone)" class="block text-xs text-muted">{{ whose('phone', reach.phone) }}</span>
        </span>
        <button type="button" :class="copyClass" @click="copy('phone', reach.phone.value)">
          {{ copied === 'phone' ? t('office.contact.copied') : t('office.contact.copy') }}
        </button>
      </div>
      <div v-if="reach.email" class="flex items-center gap-3">
        <AppIcon name="mail" :size="18" class="text-muted" />
        <span class="min-w-0 flex-1">
          <a :href="`mailto:${reach.email.value}`" class="font-semibold [overflow-wrap:anywhere] hover:underline">{{ reach.email.value }}</a>
          <span v-if="whose('email', reach.email)" class="block text-xs text-muted">{{ whose('email', reach.email) }}</span>
        </span>
        <button type="button" :class="copyClass" @click="copy('email', reach.email.value)">
          {{ copied === 'email' ? t('office.contact.copied') : t('office.contact.copy') }}
        </button>
      </div>
      <p v-if="problem" class="text-sm font-semibold text-problem" role="alert">{{ problem }}</p>
    </div>
    </FoldPanel>

    <!-- Phone and tablet: Call and Email as large buttons, under the thumb. -->
    <SheetDialog v-if="!desk" ref="sheet" :title="t('office.contact.open', { name: person.name })">
      <template #header="{ close }">
        <div class="flex items-start gap-2 px-4 pb-3">
          <div class="min-w-0 flex-1">
            <h2 class="text-lg leading-tight font-bold [overflow-wrap:anywhere]">{{ person.name }}</h2>
            <p class="text-sm text-muted [overflow-wrap:anywhere]">{{ order.location.name }}</p>
          </div>
          <button type="button" data-vaul-no-drag class="pressable -mr-2 flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-well" :aria-label="t('order.close')" @click="close()">
            <AppIcon name="close" />
          </button>
        </div>
      </template>
      <div class="space-y-2 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
        <a
          v-if="reach.phone"
          :href="`tel:${reach.phone.value}`"
          class="raised pressable flex min-h-16 items-center gap-3 rounded-lg border border-key-edge bg-key px-4 py-2 active:bg-tap"
        >
          <AppIcon name="phone" class="text-secondary-text" />
          <span class="min-w-0 flex-1">
            <span class="block font-bold">{{ t('office.contact.call') }}</span>
            <span class="tabular block text-sm text-muted">{{ formatPhone(reach.phone.value) }}</span>
            <span v-if="whose('phone', reach.phone)" class="block text-sm text-muted">{{ whose('phone', reach.phone) }}</span>
          </span>
        </a>
        <a
          v-if="reach.email"
          :href="`mailto:${reach.email.value}`"
          class="raised pressable flex min-h-16 items-center gap-3 rounded-lg border border-key-edge bg-key px-4 py-2 active:bg-tap"
        >
          <AppIcon name="mail" class="text-secondary-text" />
          <span class="min-w-0 flex-1">
            <span class="block font-bold">{{ t('office.contact.email') }}</span>
            <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ reach.email.value }}</span>
            <span v-if="whose('email', reach.email)" class="block text-sm text-muted">{{ whose('email', reach.email) }}</span>
          </span>
        </a>
      </div>
    </SheetDialog>
  </div>
</template>
