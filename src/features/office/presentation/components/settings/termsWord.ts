import { useI18n } from 'vue-i18n'

/** Payment terms in words: "On receipt", "30 days". */
export function useTermsWord() {
  const { t } = useI18n()
  return (days: number): string => (days === 0 ? t('businessSettings.payments.onReceipt') : t('businessSettings.payments.days', { n: days }))
}
