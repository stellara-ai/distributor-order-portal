/** The app's usual reasons, in the person's language, until a business sets its own. */
export function useUsualActionReasons(t: (key: string) => string) {
  return {
    cancel: () => [t('office.businessCancel.reasons.stock'), t('office.businessCancel.reasons.called'), t('office.businessCancel.reasons.duplicate')],
    correction: () => [t('office.correction.reasons.price'), t('office.correction.reasons.quantity'), t('office.correction.reasons.product')],
  }
}

/** A saved list of reasons as the reasons editor shows it: the business's, else the usual ones. */
export const shownReasons = (saved: unknown, usual: () => string[]) => (Array.isArray(saved) ? (saved as string[]) : usual()).map((name) => ({ name, needsLook: false }))
