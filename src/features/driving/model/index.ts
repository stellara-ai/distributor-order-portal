import type { IsoDate } from '@core/ordering'

export type { DriveCategory, DriveLine, DriveOrder, DrivePlace, DriveStop, PickGroup, PickItem, PickProduct, PickStop } from '@core/pickList'

/** The days the driver can look at: today, then the next delivery days that have orders. */
export interface DriveDays {
  today: IsoDate
  days: IsoDate[]
}

/** How the pick list is read: summed by product, or stop by stop. */
export type PickView = 'product' | 'stop'
