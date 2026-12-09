import { useI18n } from 'vue-i18n'

import type { CustomerFeature } from '@core/customerFeatures'

/** Each customer feature's name and the line saying what the customer sees, the same on the business's and a client's page. */
export function useFeatureWords() {
  const { t } = useI18n()
  const labels: Record<CustomerFeature, () => string> = {
    favorites: () => t('businessSettings.customerFeatures.favorites'),
    reminders: () => t('businessSettings.customerFeatures.reminders'),
    schedules: () => t('businessSettings.customerFeatures.schedules'),
    autoSend: () => t('businessSettings.customerFeatures.autoSend'),
    pictureView: () => t('businessSettings.customerFeatures.pictureView'),
    suggestFavorites: () => t('businessSettings.customerFeatures.suggestFavorites'),
  }
  const hints: Partial<Record<CustomerFeature, () => string>> = {
    favorites: () => t('businessSettings.customerFeatures.favoritesHint'),
    reminders: () => t('businessSettings.customerFeatures.remindersHint'),
    schedules: () => t('businessSettings.customerFeatures.schedulesHint'),
    autoSend: () => t('businessSettings.customerFeatures.autoSendHint'),
    pictureView: () => t('businessSettings.customerFeatures.pictureViewHint'),
    suggestFavorites: () => t('businessSettings.customerFeatures.suggestFavoritesHint'),
  }
  return { label: (feature: CustomerFeature) => labels[feature](), hint: (feature: CustomerFeature) => hints[feature]?.() ?? '' }
}
