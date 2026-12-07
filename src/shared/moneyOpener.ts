import { inject, type InjectionKey, provide } from 'vue'

/** What the history's money steps open, where the screen has somewhere to open them. */
export interface MoneyOpener {
  /** A payment's own page. */
  payment?: (paymentId: string) => void
  /** A credit memo, in the Credit sheet of its invoice. */
  memo?: (memoId: string, invoiceId: string) => void
}

const key: InjectionKey<MoneyOpener> = Symbol('money opener')

/**
 * The office's screens make the history's payments and credit memos links; the customer's provide
 * none, and they stay plain words.
 */
export function provideMoneyOpener(opener: MoneyOpener) {
  provide(key, opener)
}

export function useMoneyOpener(): MoneyOpener {
  return inject(key, {})
}
