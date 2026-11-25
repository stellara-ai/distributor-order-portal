import { type DeliveryTimeSetting, deliveryPeriods, noDeliveryTimes } from '@core/delivery'
import type { Weekday } from '@core/ordering'
import * as z from 'zod'

import type { BusinessBrand } from '../brand'
import { api } from './client'

const offered = z.object({ offered: z.boolean(), from: z.string(), to: z.string() })
const deliveryTimes = z.object({
  periods: z.object(Object.fromEntries(deliveryPeriods.map((period) => [period, offered])) as Record<(typeof deliveryPeriods)[number], typeof offered>),
  exact: offered,
})
// The colours are checked again where they reach the page (`shared/brand.ts`).
const branding = z.object({
  primary: z.string().optional(),
  onPrimary: z.string().optional(),
  bar: z.string().optional(),
  onBar: z.string().optional(),
  barDark: z.string().optional(),
  onBarDark: z.string().optional(),
})
const businessRow = z.object({
  id: z.string(),
  name: z.string(),
  address: z.array(z.string()),
  email: z.string(),
  phone: z.string(),
  branding,
  time_zone: z.string(),
  delivery_weekdays: z.array(z.custom<Weekday>((day) => Number.isInteger(day) && Number(day) >= 0 && Number(day) <= 6)),
  delivery_times: deliveryTimes.nullable(),
})
const membershipRow = z.object({ client_id: z.string().nullable(), businesses: businessRow })

/** The person's place in a business, and what every member may read about that business. */
export interface Place {
  clientId: string | null
  business: {
    id: string
    name: string
    address: string[]
    email: string
    phone: string
    brand: BusinessBrand
    timeZone: string
    deliveryWeekdays: Weekday[]
    deliveryTimes: DeliveryTimeSetting
  }
}

/** The business the signed-in person opens in this role: their first, until each business has its own address. */
export async function placeOf(role: 'admin' | 'client'): Promise<Place> {
  const { data: session } = await api().auth.getSession()
  const userId = session.session?.user.id
  if (!userId) throw new Error('Nobody is signed in.')
  const { data, error } = await api()
    .from('memberships')
    .select('client_id, businesses (id, name, address, email, phone, branding, time_zone, delivery_weekdays, delivery_times)')
    .eq('user_id', userId)
    .eq('role', role)
    .is('removed_at', null)
    .order('created_at')
    .limit(1)
  if (error) throw new Error(`Reading the business failed: ${error.code}`)
  const [row] = z.array(membershipRow).parse(data)
  if (!row) throw new Error(`The person is not a ${role} of any business.`)
  const { id, name, address, email, phone } = row.businesses
  return {
    clientId: row.client_id,
    business: {
      id,
      name,
      address,
      email,
      phone,
      brand: { name, ...row.businesses.branding },
      timeZone: row.businesses.time_zone,
      deliveryWeekdays: row.businesses.delivery_weekdays,
      deliveryTimes: row.businesses.delivery_times ?? noDeliveryTimes,
    },
  }
}
