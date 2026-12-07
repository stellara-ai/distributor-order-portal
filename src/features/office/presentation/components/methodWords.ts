import { useI18n } from 'vue-i18n'

import type { PaymentRecord } from '../../model/payments'

/** How a payment came, in the screen's language: "Check", "Zelle", "Opening balance". */
export function useMethodWords() {
  const { t } = useI18n()
  const words: Record<PaymentRecord['method'], () => string> = {
    check: () => t('office.payment.methods.check'),
    bank_transfer: () => t('office.payment.methods.bank_transfer'),
    zelle: () => t('office.payment.methods.zelle'),
    cash: () => t('office.payment.methods.cash'),
    card: () => t('office.payment.methods.card'),
    other: () => t('office.payment.methods.other'),
    opening_balance: () => t('office.payment.methods.opening_balance'),
  }
  return (method: PaymentRecord['method']): string => words[method]()
}
