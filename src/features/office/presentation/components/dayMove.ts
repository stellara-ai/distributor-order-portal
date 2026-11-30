import type { Weekday } from '@core/ordering'

/** Moving an order to another delivery day, as the screens show it: which days, and how the last try went. */
export interface DayMove {
  deliveryWeekdays: readonly Weekday[]
  /** The order being moved right now. */
  saving: string | undefined
  /** The order that could not be moved. */
  failed: string | undefined
  /** It could not be moved because the person may not change orders. */
  notAllowed: boolean
  /** No connection. */
  disabled: boolean
  /** The person may change orders; anyone else still sees the day and may call. */
  allowed: boolean
}
