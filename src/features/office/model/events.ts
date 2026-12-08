import { cellOf, eventChannels, type EventChange, type EventLevelView, eventsOf, type EventSetting, hasSetting, type Level, type OrderEvent, type Side } from '@core/events'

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
}

const order: readonly ('app' | Level)[] = ['location', 'client', 'business', 'app']

/** The columns a side's grid has, in order: the order page, then who it goes to or Show who, then the channels. */
export function columnsOf(side: Side): EventSetting[] {
  return ['page', ...(side === 'team' ? (['office', 'drivers'] as const) : (['who'] as const)), ...eventChannels]
}

/** A side's events for one level: each cell's value, the level's own answer and what it follows. */
export function eventRows(view: EventLevelView, side: Side): EventRow[] {
  return eventsOf(side).map(({ key }) => {
    const cells = columnsOf(side)
      .filter((setting) => hasSetting(key, side, setting))
      .map((setting): EventCell => {
        const cell = cellOf(view.chain, side, key, setting)
        return { setting, value: cell.value, ...(cell.own === undefined ? {} : { own: cell.own }), from: cell.inherited.from }
      })
    const from = order.filter((level) => cells.some((cell) => cell.own === undefined && cell.from === level))
    return { event: key, cells, own: cells.some((cell) => cell.own !== undefined), from }
  })
}

/** The changes that send a row's own answers back to the level above. */
export function resetOf(row: EventRow, side: Side): EventChange[] {
  return row.cells.filter((cell) => cell.own !== undefined).map((cell) => ({ side, event: row.event, setting: cell.setting, value: null }))
}
