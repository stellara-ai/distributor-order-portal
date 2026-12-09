import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import * as z from 'zod'

import { type ProductLook, productLooks } from '@core/customerFeatures'

import { readStored, writeStored } from '@/shared/deviceStorage'
import { type Appearance, appearances, applyAppearance, resolveTheme, type TextSize, textSizes } from './appearance'
import { matchStatusBar } from './brand'
import { type AppLocale, i18n, supportedLocales } from './i18n'

/** Which list the ordering screens open on: the location's usual products, or every product. */
export const startViews = ['usual', 'all'] as const
export type StartView = (typeof startViews)[number]

export { type ProductLook, productLooks } from '@core/customerFeatures'

const storageKey = 'order-portal.preferences.v1'
const schema = z.object({
  locale: z.enum(supportedLocales).optional(),
  locationId: z.string().optional(),
  startView: z.enum(startViews).optional(),
  productLook: z.enum(productLooks).optional(),
  appearance: z.enum(appearances).optional(),
  textSize: z.enum(textSizes).optional(),
  usualHintSeen: z.boolean().optional(),
  smsAskClosed: z.boolean().optional(),
  reminderOfferClosed: z.array(z.string()).max(50).optional(),
  favoriteOfferClosed: z.array(z.string()).max(50).optional(),
})

const darkQuery = '(prefers-color-scheme: dark)'

/**
 * Choices kept on this device: the screen language, the location last ordered
 * for, the list ordering opens on, the appearance and the text size. They move
 * to the user's profile once sign-in exists, so they follow the person to another phone.
 */
export const usePreferencesStore = defineStore('preferences', () => {
  const stored = readStored(storageKey, schema) ?? {}
  const locale = ref<AppLocale>(stored.locale ?? i18n.global.locale.value)
  const locationId = ref<string | undefined>(stored.locationId)
  const startView = ref<StartView>(stored.startView ?? 'usual')
  const productLook = ref<ProductLook>(stored.productLook ?? 'list')
  const appearance = ref<Appearance>(stored.appearance ?? 'auto')
  const textSize = ref<TextSize>(stored.textSize ?? 'standard')
  /** The line that explains the usual quantity has been read, once. */
  const usualHintSeen = ref(stored.usualHintSeen ?? false)
  /** "Not now" to the one-time question about text messages, on this device. */
  const smsAskClosed = ref(stored.smsAskClosed ?? false)
  /** "No thanks" to the offered reminder, by location, on this device. */
  const reminderOfferClosed = ref<string[]>(stored.reminderOfferClosed ?? [])
  /** "No thanks" to an order offered as a favorite, by location and its products, on this device. */
  const favoriteOfferClosed = ref<string[]>(stored.favoriteOfferClosed ?? [])

  // "Automatic" follows the phone, including when the phone switches at sunset.
  const media = globalThis.matchMedia?.(darkQuery)
  const phoneIsDark = ref(media?.matches ?? false)
  media?.addEventListener('change', (event) => (phoneIsDark.value = event.matches))
  const theme = computed(() => resolveTheme(appearance.value, phoneIsDark.value))

  watch(
    [locale, locationId, startView, productLook, appearance, textSize, usualHintSeen, smsAskClosed, reminderOfferClosed, favoriteOfferClosed],
    () => {
      i18n.global.locale.value = locale.value
      writeStored(storageKey, {
        locale: locale.value,
        locationId: locationId.value,
        startView: startView.value,
        productLook: productLook.value,
        appearance: appearance.value,
        textSize: textSize.value,
        usualHintSeen: usualHintSeen.value,
        smsAskClosed: smsAskClosed.value,
        reminderOfferClosed: reminderOfferClosed.value,
        favoriteOfferClosed: favoriteOfferClosed.value,
      })
    },
    { immediate: true },
  )

  watch(
    [theme, textSize],
    () => {
      if (typeof document === 'undefined') return
      applyAppearance(theme.value, textSize.value)
      matchStatusBar()
    },
    { immediate: true },
  )

  return { locale, locationId, startView, productLook, appearance, textSize, usualHintSeen, smsAskClosed, reminderOfferClosed, favoriteOfferClosed, theme }
})
