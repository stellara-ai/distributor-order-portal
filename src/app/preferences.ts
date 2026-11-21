import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import * as z from 'zod'

import { readStored, writeStored } from '@/shared/deviceStorage'
import { type AppLocale, i18n, supportedLocales } from './i18n'

/** Which list the ordering screens open on: the location's usual products, or every product. */
export const startViews = ['usual', 'all'] as const
export type StartView = (typeof startViews)[number]

const storageKey = 'order-portal.preferences.v1'
const schema = z.object({
  locale: z.enum(supportedLocales).optional(),
  locationId: z.string().optional(),
  startView: z.enum(startViews).optional(),
})

/**
 * Choices kept on this device: the screen language, the location last ordered
 * for, and the list ordering opens on. They move to the user's profile once
 * sign-in exists, so they follow the person to another phone.
 */
export const usePreferencesStore = defineStore('preferences', () => {
  const stored = readStored(storageKey, schema) ?? {}
  const locale = ref<AppLocale>(stored.locale ?? i18n.global.locale.value)
  const locationId = ref<string | undefined>(stored.locationId)
  const startView = ref<StartView>(stored.startView ?? 'usual')

  watch(
    [locale, locationId, startView],
    () => {
      i18n.global.locale.value = locale.value
      writeStored(storageKey, { locale: locale.value, locationId: locationId.value, startView: startView.value })
    },
    { immediate: true },
  )

  return { locale, locationId, startView }
})
