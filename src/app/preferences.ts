import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import * as z from 'zod'

import { readStored, writeStored } from '@/shared/deviceStorage'
import { type AppLocale, i18n, supportedLocales } from './i18n'

const storageKey = 'order-portal.preferences.v1'
const schema = z.object({
  locale: z.enum(supportedLocales).optional(),
  locationId: z.string().optional(),
})

/** Choices kept on this device: the screen language and the location last ordered for. */
export const usePreferencesStore = defineStore('preferences', () => {
  const stored = readStored(storageKey, schema) ?? {}
  const locale = ref<AppLocale>(stored.locale ?? i18n.global.locale.value)
  const locationId = ref<string | undefined>(stored.locationId)

  watch(
    [locale, locationId],
    () => {
      i18n.global.locale.value = locale.value
      writeStored(storageKey, { locale: locale.value, locationId: locationId.value })
    },
    { immediate: true },
  )

  return { locale, locationId }
})
