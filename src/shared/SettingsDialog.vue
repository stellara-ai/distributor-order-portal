<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { AppLocale } from '@/shared/i18n'
import type { Appearance, TextSize } from '@/shared/appearance'
import { type StartView, usePreferencesStore } from '@/shared/preferences'
import AppIcon from '@/shared/AppIcon.vue'
import { useAccount } from '@/shared/account'
import SignOut from '@/shared/SignOut.vue'

/** The person's own choices: the screen language and the list ordering opens on, and the way to sign out. */
const { t } = useI18n()
const preferences = usePreferencesStore()
const account = useAccount()
/** "Open on" only matters to people who order, so the office's sheet leaves it out. */
defineProps<{ showStartView?: boolean }>()

const dialog = ref<HTMLDialogElement>()

function open() {
  dialog.value?.showModal()
}

defineExpose({ open })

// Each language names itself, so anyone can find their own.
const languages: { value: AppLocale; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
]

const option =
  'pressable flex min-h-12 flex-1 items-center justify-center rounded-lg px-3 text-[0.9375rem] font-semibold leading-tight'
const chosen = 'bg-brand text-on-brand'
const notChosen = 'border border-key-edge bg-key text-ink active:bg-tap'

const appearanceChoices: Appearance[] = ['auto', 'light', 'dark', 'contrast']
function appearanceLabel(choice: Appearance): string {
  if (choice === 'auto') return t('settings.appearanceAuto')
  if (choice === 'light') return t('settings.appearanceLight')
  if (choice === 'dark') return t('settings.appearanceDark')
  return t('settings.appearanceContrast')
}

const textSizeChoices: TextSize[] = ['standard', 'large', 'largest']
function textSizeLabel(size: TextSize): string {
  if (size === 'standard') return t('settings.textStandard')
  if (size === 'large') return t('settings.textLarge')
  return t('settings.textLargest')
}

function startViewLabel(view: StartView): string {
  return view === 'usual' ? t('order.usualTitle') : t('order.catalogTitle')
}
</script>

<template>
  <dialog
    ref="dialog"
    class="m-0 mt-auto max-h-[90dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-lg bg-ground p-0 text-ink shadow-float backdrop:bg-black/45 sm:m-auto sm:max-w-md sm:rounded-lg"
    aria-labelledby="settings-title"
    @click.self="dialog?.close()"
  >
    <div class="flex items-center justify-between border-b border-line px-4 py-2">
      <h2 id="settings-title" class="text-lg font-bold">{{ t('settings.title') }}</h2>
      <button
        type="button"
        class="pressable -mr-2 flex size-11 items-center justify-center rounded-lg active:bg-well"
        :aria-label="t('order.close')"
        @click="dialog?.close()"
      >
        <AppIcon name="close" />
      </button>
    </div>
    <div class="space-y-6 px-4 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
      <fieldset>
        <legend class="quiet-label">{{ t('settings.language') }}</legend>
        <div class="mt-2 flex gap-2">
          <button
            v-for="language in languages"
            :key="language.value"
            type="button"
            :lang="language.value"
            :class="[option, preferences.locale === language.value ? chosen : notChosen]"
            :aria-pressed="preferences.locale === language.value"
            @click="preferences.locale = language.value"
          >
            {{ language.label }}
          </button>
        </div>
      </fieldset>
      <fieldset>
        <legend class="quiet-label">{{ t('settings.appearance') }}</legend>
        <div class="mt-2 grid grid-cols-2 gap-2">
          <button
            v-for="choice in appearanceChoices"
            :key="choice"
            type="button"
            :class="[option, preferences.appearance === choice ? chosen : notChosen]"
            :aria-pressed="preferences.appearance === choice"
            @click="preferences.appearance = choice"
          >
            {{ appearanceLabel(choice) }}
          </button>
        </div>
        <p class="mt-2 text-sm text-muted">{{ t('settings.appearanceHint') }}</p>
      </fieldset>
      <fieldset>
        <legend class="quiet-label">{{ t('settings.textSize') }}</legend>
        <div class="mt-2 flex gap-2">
          <button
            v-for="(size, index) in textSizeChoices"
            :key="size"
            type="button"
            :class="[option, preferences.textSize === size ? chosen : notChosen]"
            :style="{ fontSize: ['0.9375rem', '1.0625rem', '1.1875rem'][index] }"
            :aria-pressed="preferences.textSize === size"
            @click="preferences.textSize = size"
          >
            {{ textSizeLabel(size) }}
          </button>
        </div>
      </fieldset>
      <fieldset v-if="showStartView">
        <legend class="quiet-label">{{ t('settings.openOn') }}</legend>
        <div class="mt-2 flex gap-2">
          <button
            v-for="view in (['usual', 'all'] as const)"
            :key="view"
            type="button"
            :class="[option, preferences.startView === view ? chosen : notChosen]"
            :aria-pressed="preferences.startView === view"
            @click="preferences.startView = view"
          >
            {{ startViewLabel(view) }}
          </button>
        </div>
        <p class="mt-2 text-sm text-muted">{{ t('settings.openOnHint') }}</p>
      </fieldset>
      <slot :close="() => dialog?.close()" />
      <SignOut v-if="account" class="border-t border-line pt-4" :account="account" />
    </div>
  </dialog>
</template>
