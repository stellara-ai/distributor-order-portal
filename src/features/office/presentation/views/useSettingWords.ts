import { useI18n } from 'vue-i18n'

import { paymentDefaults } from '@core/payments'
import { type SectionId, type SettingKey, switchableChannels } from '@core/settings'
import { arrivals, usualSigning } from '@core/signing'

import { useArrivalWords } from '../components/settings/signingWords'
import { useTermsWord } from '../components/settings/termsWord'

/**
 * How settings read to a person: each section's name and line about it, each setting's name, a
 * value in words (for "Save this change?"), and a section's state in a few words for the list.
 */
export function useSettingWords() {
  const { t, locale } = useI18n()
  const arrivalWord = useArrivalWords()
  const termsWord = useTermsWord()

  const sections: Record<SectionId, () => string> = {
    business: () => t('businessSettings.sections.business'),
    brand: () => t('businessSettings.sections.brand'),
    orders: () => t('businessSettings.sections.orders'),
    invoices: () => t('businessSettings.sections.invoices'),
    payments: () => t('businessSettings.sections.payments'),
    deliveries: () => t('businessSettings.sections.deliveries'),
    users: () => t('businessSettings.sections.users'),
    roles: () => t('businessSettings.sections.roles'),
    clients: () => t('businessSettings.sections.clients'),
    routes: () => t('businessSettings.sections.routes'),
    products: () => t('businessSettings.sections.products'),
    prices: () => t('businessSettings.sections.prices'),
    printers: () => t('businessSettings.sections.printers'),
    notices: () => t('businessSettings.sections.notices'),
    events: () => t('events.title'),
    signing: () => t('businessSettings.sections.signing'),
    clientsSee: () => t('businessSettings.sections.clientsSee'),
    drivers: () => t('businessSettings.sections.drivers'),
  }
  const abouts: Partial<Record<SectionId, () => string>> = {
    business: () => t('businessSettings.about.business'),
    orders: () => t('businessSettings.about.orders'),
    invoices: () => t('businessSettings.about.invoices'),
    payments: () => t('businessSettings.about.payments'),
    deliveries: () => t('businessSettings.about.deliveries'),
    brand: () => t('businessSettings.about.brand'),
    users: () => t('businessSettings.about.users'),
    roles: () => t('businessSettings.about.roles'),
    clients: () => t('businessSettings.about.clients'),
    routes: () => t('businessSettings.about.routes'),
    products: () => t('businessSettings.about.products'),
    prices: () => t('businessSettings.about.prices'),
    printers: () => t('businessSettings.about.printers'),
    notices: () => t('businessSettings.about.notices'),
    events: () => t('events.about'),
    signing: () => t('businessSettings.about.signing'),
    clientsSee: () => t('businessSettings.about.clientsSee'),
    drivers: () => t('businessSettings.about.drivers'),
  }
  const settings: Partial<Record<SettingKey, () => string>> = {
    'business.name': () => t('businessSettings.business.name'),
    'business.address': () => t('businessSettings.business.address'),
    'business.addressPlace': () => t('businessSettings.business.address'),
    'business.phone': () => t('businessSettings.business.phone'),
    'business.email': () => t('businessSettings.business.email'),
    'invoices.numbering': () => t('businessSettings.invoices.numbering'),
    'invoices.firstNumber': () => t('businessSettings.invoices.firstNumber'),
    'invoices.pacaNotice': () => t('businessSettings.invoices.paca'),
    'invoices.correctionMethod': () => t('businessSettings.invoices.correction'),
    'orders.nextNumber': () => t('businessSettings.orders.nextNumber'),
    'payments.terms': () => t('businessSettings.payments.terms'),
    'payments.methods': () => t('businessSettings.payments.methods'),
    'statements.day': () => t('businessSettings.statements.day'),
    'statements.sending': () => t('businessSettings.statements.sending'),
    'statements.includes': () => t('businessSettings.statements.includes'),
    'statements.grouping': () => t('businessSettings.statements.grouping'),
    'statements.attach': () => t('businessSettings.statements.attach'),
    'statements.copyTo': () => t('businessSettings.statements.copies'),
    'accountant.email': () => t('businessSettings.statements.accountantEmail'),
    'reasons.cancel': () => t('businessSettings.orders.cancelReasons'),
    'reasons.cancelOtherWords': () => `${t('businessSettings.orders.cancelReasons')}: ${t('businessSettings.reasons.otherWords')}`,
    'reasons.correction': () => t('businessSettings.invoices.correctionReasons'),
    'reasons.correctionOtherWords': () => `${t('businessSettings.invoices.correctionReasons')}: ${t('businessSettings.reasons.otherWords')}`,
    'deliveries.weekdays': () => t('businessSettings.deliveries.days'),
    'channels.email': () => t('businessSettings.notices.email'),
    'channels.push': () => t('businessSettings.notices.push'),
    'channels.sms': () => t('businessSettings.notices.sms'),
    'channels.whatsapp': () => t('businessSettings.notices.whatsapp'),
    'notices.tellSigner': () => t('businessSettings.notices.tellSigner'),
    'signing.clientSigns': () => t('businessSettings.own.clientSigns'),
    'signing.arrival': () => t('signingSettings.question'),
    'signing.reasons': () => t('signingSettings.reasons'),
    'signing.checkItems': () => t('signingSettings.checkItems'),
    'signing.problemTypes': () => t('signingSettings.problemTypes'),
    'history.clientSeesChanges': () => t('businessSettings.own.seesChanges'),
    'notices.everyoneAtLocation': () => t('businessSettings.switches.everyone'),
    'notices.allowances': () => t('businessSettings.own.notifications'),
    'drivers.mayInvoice': () => t('businessSettings.switches.mayInvoice'),
  }
  const choices: Record<string, () => string> = {
    shared: () => t('businessSettings.invoices.shared'),
    per_client: () => t('businessSettings.invoices.perClient'),
    void_and_replace: () => t('businessSettings.invoices.voidReplace'),
    revise: () => t('businessSettings.invoices.revise'),
    ask: () => t('businessSettings.invoices.ask'),
    presets: () => arrivalWord('presets'),
    reasons: () => arrivalWord('reasons'),
    none: () => arrivalWord('none'),
    review: () => t('businessSettings.statements.review'),
    automatic: () => t('businessSettings.statements.automatic'),
  }

  const weekday = (day: number) => new Intl.DateTimeFormat(locale.value, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 10, 22 + day)))

  function value(key: SettingKey, given: unknown): string {
    if (given === undefined || given === '' || (Array.isArray(given) && given.length === 0)) return t('businessSettings.notSet')
    if (typeof given === 'string' && choices[given]) return choices[given]()
    if (key === 'payments.terms' && typeof given === 'number') return termsWord(given)
    if (key === 'statements.day') return given === 'off' ? t('businessSettings.statements.onRequest') : t('businessSettings.statements.dayOf', { n: given })
    if (key === 'invoices.pacaNotice' && typeof given === 'string') return given.length > 60 ? `${given.slice(0, 60)}…` : given
    // A reason is said by its name.
    if (Array.isArray(given)) return given.map((item: unknown) => (typeof item === 'object' && item !== null && 'name' in item ? String(item.name) : String(item))).join(', ')
    return String(given)
  }

  function summary(id: SectionId, get: (key: SettingKey) => unknown, lists: { people?: number; printer?: string; routes?: { count: number; unrouted: number }; clients?: number; roles?: number; products?: readonly { itemCode: string | null }[]; priceLists?: number } = {}): string {
    if (id === 'business') return typeof get('business.name') === 'string' ? (get('business.name') as string) : t('businessSettings.notSet')
    if (id === 'invoices') {
      const first = get('invoices.numbering') === 'per_client' ? t('businessSettings.invoices.perClient') : get('invoices.firstNumber') === undefined ? t('businessSettings.summary.noNumber') : t('businessSettings.summary.next', { number: get('invoices.firstNumber') })
      const wait = get('invoices.waitMinutes') === 0 ? t('businessSettings.invoices.noWait') : t('businessSettings.invoices.minutes', { n: get('invoices.waitMinutes') })
      return `${first} · ${wait}`
    }
    if (id === 'payments') return termsWord(typeof get('payments.terms') === 'number' ? (get('payments.terms') as number) : paymentDefaults.terms)
    if (id === 'deliveries') {
      const days = Array.isArray(get('deliveries.weekdays')) ? (get('deliveries.weekdays') as number[]) : []
      if (days.length === 7) return t('businessSettings.summary.everyDay')
      return days.length === 0 ? t('businessSettings.summary.noDays') : [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(weekday).join(' ')
    }
    if (id === 'brand') return get('brand.primary') ? String(get('brand.primary')) : t('businessSettings.summary.defaultLook')
    if (id === 'users') return lists.people === undefined ? '' : t('businessSettings.summary.people', lists.people)
    if (id === 'roles') return lists.roles === undefined ? '' : String(lists.roles)
    if (id === 'prices') return lists.priceLists === undefined ? '' : t('businessSettings.prices.lists', lists.priceLists)
    if (id === 'products') {
      if (!lists.products) return ''
      const missing = lists.products.filter((product) => product.itemCode === null).length
      return missing === 0 ? String(lists.products.length) : t('businessSettings.products.summaryMissing', { n: lists.products.length, missing })
    }
    if (id === 'clients') return lists.clients === undefined ? '' : lists.clients === 0 ? t('businessSettings.clients.empty') : String(lists.clients)
    if (id === 'routes') {
      const routes = lists.routes
      if (!routes) return ''
      if (routes.count === 0) return t('businessSettings.routes.summaryNone')
      return routes.unrouted > 0 ? t('businessSettings.routes.summary', { routes: routes.count, unrouted: routes.unrouted }) : t('businessSettings.routes.summaryDone', { routes: routes.count })
    }
    if (id === 'notices') {
      const on = switchableChannels.filter((channel) => get(`channels.${channel}`) === true).map((channel) => settings[`channels.${channel}`]?.() ?? channel)
      return on.length === 0 ? t('businessSettings.notices.off') : on.join(', ')
    }
    if (id === 'signing') return arrivalWord(arrivals.find((arrival) => arrival === get('signing.arrival')) ?? usualSigning.arrival)
    if (id === 'orders') return typeof get('orders.nextNumber') === 'number' ? t('businessSettings.summary.next', { number: get('orders.nextNumber') }) : ''
    if (id === 'drivers') return get('drivers.mayInvoice') === false ? t('businessSettings.off') : t('businessSettings.on')
    if (id === 'printers') {
      const auto = get('printers.automatic') ? t('businessSettings.summary.autoOn') : t('businessSettings.summary.autoOff')
      return lists.printer ? `${lists.printer} · ${auto}` : t('businessSettings.summary.noPrinter')
    }
    return ''
  }

  return {
    section: (id: SectionId) => sections[id](),
    about: (id: SectionId) => abouts[id]?.() ?? '',
    setting: (key: SettingKey) => settings[key]?.() ?? key,
    value,
    summary,
  }
}
