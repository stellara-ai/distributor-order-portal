import { useI18n } from 'vue-i18n'

import type { EventSetting, Level, OrderEvent } from '@core/events'

import type { IconName } from './AppIcon.vue'

/**
 * Each event of an order as its history shows it: the same icon on the same color as its step, and
 * its name. Every screen that lists events (Notifications and events, a person's Preferences) uses it.
 */
export const eventMarks: Record<OrderEvent, { icon: IconName; tone: string }> = {
  ordered: { icon: 'send', tone: 'bg-new-tint text-new' },
  changed: { icon: 'edit', tone: 'bg-by-office-tint text-by-office' },
  products_changed: { icon: 'edit', tone: 'bg-by-office-tint text-by-office' },
  day_changed: { icon: 'calendar', tone: 'bg-by-office-tint text-by-office' },
  cancel_asked: { icon: 'close', tone: 'bg-problem-tint text-problem' },
  cancel_withdrawn: { icon: 'repeat', tone: 'bg-well text-ink' },
  kept: { icon: 'check', tone: 'bg-well text-ink' },
  canceled: { icon: 'close', tone: 'bg-problem text-ground' },
  canceled_by_business: { icon: 'close', tone: 'bg-problem text-ground' },
  invoiced: { icon: 'check', tone: 'bg-ok-tint text-ok' },
  invoice_undone: { icon: 'repeat', tone: 'bg-well text-ink' },
  invoice_voided: { icon: 'close', tone: 'bg-problem-tint text-problem' },
  invoice_corrected: { icon: 'edit', tone: 'bg-waiting-tint text-waiting' },
  delivered: { icon: 'truck', tone: 'bg-well text-ink' },
  delivery_late: { icon: 'clock', tone: 'bg-waiting-tint text-waiting' },
  signed_for_you: { icon: 'signature', tone: 'bg-well text-ink' },
  payment: { icon: 'cash', tone: 'bg-ok-tint text-ok' },
  payment_taken_off: { icon: 'alert', tone: 'bg-problem-tint text-problem' },
  credit: { icon: 'receipt-refund', tone: 'bg-by-office-tint text-by-office' },
  credit_voided: { icon: 'close', tone: 'bg-problem-tint text-problem' },
  payment_overdue: { icon: 'clock', tone: 'bg-problem-tint text-problem' },
  payment_still_overdue: { icon: 'clock', tone: 'bg-problem-tint text-problem' },
  not_invoiced: { icon: 'alert', tone: 'bg-waiting-tint text-waiting' },
  order_reminder: { icon: 'bell', tone: 'bg-well text-ink' },
  favorite_ready: { icon: 'bookmark-plus', tone: 'bg-well text-ink' },
  scheduled_send: { icon: 'repeat', tone: 'bg-well text-ink' },
  team_member_added: { icon: 'people', tone: 'bg-well text-ink' },
  team_member_removed: { icon: 'people', tone: 'bg-well text-ink' },
  role_changed: { icon: 'lock', tone: 'bg-well text-ink' },
  person_role_changed: { icon: 'person', tone: 'bg-well text-ink' },
  account_key_changed: { icon: 'lock', tone: 'bg-waiting-tint text-waiting' },
  messaging_changed: { icon: 'mail', tone: 'bg-well text-ink' },
}

/** The words of the events and their settings, in the person's language. */
export function useEventWords() {
  const { t } = useI18n()
  const names: Record<OrderEvent, () => string> = {
    ordered: () => t('events.names.ordered'),
    changed: () => t('events.names.changed'),
    products_changed: () => t('events.names.products_changed'),
    day_changed: () => t('events.names.day_changed'),
    cancel_asked: () => t('events.names.cancel_asked'),
    cancel_withdrawn: () => t('events.names.cancel_withdrawn'),
    kept: () => t('events.names.kept'),
    canceled: () => t('events.names.canceled'),
    canceled_by_business: () => t('events.names.canceled_by_business'),
    invoiced: () => t('events.names.invoiced'),
    invoice_undone: () => t('events.names.invoice_undone'),
    invoice_voided: () => t('events.names.invoice_voided'),
    invoice_corrected: () => t('events.names.invoice_corrected'),
    delivered: () => t('events.names.delivered'),
    delivery_late: () => t('events.names.delivery_late'),
    signed_for_you: () => t('events.names.signed_for_you'),
    payment: () => t('events.names.payment'),
    payment_taken_off: () => t('events.names.payment_taken_off'),
    credit: () => t('events.names.credit'),
    credit_voided: () => t('events.names.credit_voided'),
    payment_overdue: () => t('events.names.payment_overdue'),
    payment_still_overdue: () => t('events.names.payment_still_overdue'),
    not_invoiced: () => t('events.names.not_invoiced'),
    order_reminder: () => t('events.names.order_reminder'),
    favorite_ready: () => t('events.names.favorite_ready'),
    scheduled_send: () => t('events.names.scheduled_send'),
    team_member_added: () => t('events.names.team_member_added'),
    team_member_removed: () => t('events.names.team_member_removed'),
    role_changed: () => t('events.names.role_changed'),
    person_role_changed: () => t('events.names.person_role_changed'),
    account_key_changed: () => t('events.names.account_key_changed'),
    messaging_changed: () => t('events.names.messaging_changed'),
  }
  const columns: Record<EventSetting, () => string> = {
    page: () => t('events.columns.page'),
    who: () => t('events.columns.who'),
    office: () => t('events.columns.office'),
    drivers: () => t('events.columns.drivers'),
    in_app: () => t('events.columns.in_app'),
    email: () => t('events.columns.email'),
    sms: () => t('events.columns.sms'),
    whatsapp: () => t('events.columns.whatsapp'),
    push: () => t('events.columns.push'),
  }
  const hints: Record<EventSetting, () => string> = {
    page: () => t('events.hints.page'),
    who: () => t('events.hints.who'),
    office: () => t('events.hints.office'),
    drivers: () => t('events.hints.drivers'),
    in_app: () => t('events.hints.in_app'),
    email: () => t('events.hints.email'),
    sms: () => t('events.hints.sms'),
    whatsapp: () => t('events.hints.whatsapp'),
    push: () => t('events.hints.push'),
  }
  const sources: Record<'app' | Level, () => string> = {
    app: () => t('events.from.app'),
    business: () => t('events.from.business'),
    client: () => t('events.from.client'),
    location: () => t('events.from.location'),
  }
  return {
    name: (event: OrderEvent) => names[event](),
    column: (setting: EventSetting) => columns[setting](),
    hint: (setting: EventSetting) => hints[setting](),
    from: (level: 'app' | Level) => sources[level](),
    /** Why a channel's column cannot be set, in a sentence naming it, or in a word under its heading. */
    closed: (reason: 'soon' | 'off', setting: EventSetting) =>
      reason === 'soon' ? t('events.closed.soon', { channel: columns[setting]() }) : t('events.closed.off', { channel: columns[setting]() }),
    closedShort: (reason: 'soon' | 'off') => (reason === 'soon' ? t('events.closedShort.soon') : t('events.closedShort.off')),
  }
}
