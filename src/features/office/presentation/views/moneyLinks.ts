import { inject, type InjectionKey, provide, ref, type Ref } from 'vue'
import { useRouter } from 'vue-router'

import { provideMoneyOpener } from '@/shared/moneyOpener'

/** The memo the history asked to open; each ask a new object, so the same memo opens again. */
export type CreditAsk = { memoId: string }
const key: InjectionKey<Ref<CreditAsk | undefined>> = Symbol('credit ask')

/**
 * Once per order screen, for whoever keeps payments: the history's payments open their page, its
 * credit memos the screen's one Credit sheet (on the order's invoice, the memo chosen). Without the
 * permission, both stay words.
 */
export function provideMoneyLinks(mayPay: () => boolean) {
  const router = useRouter()
  const asked = ref<CreditAsk>()
  provide(key, asked)
  const openPayment = (paymentId: string) => void router.push({ name: 'office-payment', params: { paymentId } })
  const openMemo = (memoId: string) => {
    asked.value = { memoId }
  }
  // Read as the history draws: links only while the person may keep payments.
  provideMoneyOpener({
    get payment() {
      return mayPay() ? openPayment : undefined
    },
    get memo() {
      return mayPay() ? openMemo : undefined
    },
  })
}

/** The Credit sheet listens: the memo the history asked for, if any. */
export function useCreditAsk(): Ref<CreditAsk | undefined> {
  return inject(key, ref<CreditAsk>())
}
