/** The office's delivery times as the database holds them: null until it sets any. */

import * as z from 'zod'

import { type DeliveryTimeSetting, noDeliveryTimes } from './delivery.ts'

const offered = z.object({ offered: z.boolean(), from: z.string(), to: z.string() })

export const deliverySetting = z
  .object({ periods: z.object({ morning: offered, afternoon: offered, evening: offered }), exact: offered })
  .nullable()
  .transform((setting): DeliveryTimeSetting => setting ?? noDeliveryTimes)
