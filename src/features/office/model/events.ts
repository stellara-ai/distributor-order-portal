import { type Channel, customerEvents, driverEvents, officeEvents } from '@core/notifications'
import { whatsappReadyFor } from '@core/whatsapp'
import type { SwitchableChannel } from '@core/settings'
import { cellOf, definitionOf, eventChannels, type EventChange, type EventLevelView, eventsOf, type EventSetting, hasSetting, type Level, type OrderEvent, type Side } from '@core/events'

/** One setting of an event as a level's screen shows it. */
export interface EventCell {
  setting: EventSetting
  value: boolean
  /** The level's own answer, if it gave one. */
  own?: boolean
  /** Where the answer it follows comes from. */
  from: 'app' | Level
}

export interface EventRow {
  event: OrderEvent
  cells: EventCell[]
  /** Whether the level answers any of it itself: Reset then shows. */
  own: boolean
  /** Where the answers it follows come from, nearest first. */
  from: ('app' | Level)[]
  /** The ways the app cannot send this event on yet: WhatsApp until Meta approves its template. */
  soon?: EventSetting[]
  /** The first of the team's and the account's events: a heading goes above it. */
  account?: true
}

/** A cell's reason to be closed: its whole column's, else not sending this event yet. */
export const closedAt = (closed: Partial<Record<EventSetting, ClosedReason>>, row: EventRow, setting: EventSetting): ClosedReason | undefined =>
  closed[setting] ?? (row.soon?.includes(setting) ? 'soon' : undefined)

const order: readonly ('app' | Level)[] = ['location', 'client', 'business', 'app']

/** The columns a side's grid has, in order: the order page, then who it goes to or Show who, then the channels. */
export function columnsOf(side: Side): EventSetting[] {
  return ['page', ...(side === 'team' ? (['office', 'drivers'] as const) : (['who'] as const)), ...eventChannels]
}

/** A side's events for one level: each cell's value, the level's own answer and what it follows. */
export function eventRows(view: EventLevelView, side: Side): EventRow[] {
  const firstAccount = eventsOf(side).find((definition) => definition.heardBy !== undefined)?.key
  return eventsOf(side).map(({ key }) => {
    const cells = columnsOf(side)
      .filter((setting) => hasSetting(key, side, setting))
      .map((setting): EventCell => {
        const cell = cellOf(view.chain, side, key, setting)
        return { setting, value: cell.value, ...(cell.own === undefined ? {} : { own: cell.own }), from: cell.inherited.from }
      })
    const from = order.filter((level) => cells.some((cell) => cell.own === undefined && cell.from === level))
    const heard = side === 'team' ? [...officeEvents, ...driverEvents] : customerEvents
    // Never by text or WhatsApp: the team's and the account's go in the app and by email.
    const account = definitionOf(key).heardBy !== undefined
    return {
      event: key,
      cells,
      own: cells.some((cell) => cell.own !== undefined),
      from,
      ...(account ? { soon: ['sms' as const, 'whatsapp' as const] } : whatsappReadyFor(key, heard) ? {} : { soon: ['whatsapp' as const] }),
      ...(key === firstAccount ? { account: true as const } : {}),
    }
  })
}

/** The changes that send a row's own answers back to the level above. */
export function resetOf(row: EventRow, side: Side): EventChange[] {
  return row.cells.filter((cell) => cell.own !== undefined).map((cell) => ({ side, event: row.event, setting: cell.setting, value: null }))
}

const sameFrom = (a: readonly ('app' | Level)[], b: readonly ('app' | Level)[]) => a.length === b.length && a.every((level, index) => level === b[index])

/** The source most rows follow: said once above the grid, so each row names only a different one. */
export function usualFrom(rows: readonly EventRow[]): ('app' | Level)[] {
  let best: ('app' | Level)[] = []
  let most = 0
  for (const row of rows) {
    const count = rows.filter((other) => sameFrom(other.from, row.from)).length
    if (count > most) [best, most] = [row.from, count]
  }
  return best
}

/** Why a channel's column cannot be set: the app cannot send on it yet, or the business has it off. */
export type ClosedReason = 'soon' | 'off'

/** The channels closed for now, and why: not sending yet comes first, then the business's own switch. */
export function closedChannels(on: Partial<Record<SwitchableChannel, boolean>>, sending: readonly Channel[]): Partial<Record<EventSetting, ClosedReason>> {
  const closed: Partial<Record<EventSetting, ClosedReason>> = {}
  for (const channel of ['email', 'push', 'sms', 'whatsapp'] as const) {
    if (!sending.includes(channel)) closed[channel] = 'soon'
    else if (on[channel] !== true) closed[channel] = 'off'
  }
  return closed
}
